// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";

/// @notice Uniswap UniversalRouter, as deployed on Robinhood Chain. Routes to v3 and v4 pools.
interface IUniversalRouter {
    function execute(bytes calldata commands, bytes[] calldata inputs, uint256 deadline) external payable;
}

/**
 * @title  Stock Gains: StockGainsOrderBook
 * @notice Take-profit ("gain") orders for tokenized stocks on Robinhood Chain.
 *
 *  1. A user deposits stock tokens and sets the minimum they will accept for them
 *     (their gain target), e.g. 10 NVDA for at least 2,000 USDG.
 *  2. The keeper watches the real Uniswap price. Once the market can pay the
 *     target, it executes the order through the official Uniswap UniversalRouter
 *     (Uniswap v3 or v4 pools).
 *  3. The contract checks the user receives AT LEAST their minimum after fees.
 *     If not, the whole transaction reverts and nothing is sold.
 *
 *  Guarantees, enforced in code:
 *   - Nobody, including the owner and keeper, can withdraw users' tokens. There is no
 *     withdraw, rescue or sweep function. Tokens leave only back to their owner (cancel)
 *     or in a sale that pays the owner at least their minimum.
 *   - The swap router is fixed at deployment and can never be changed.
 *   - Sales may only use Uniswap pools on this contract's allow-list. A new pool only
 *     becomes usable 24 hours after it is announced on-chain, so nobody can quietly
 *     route orders through a pool they built to skim the gains.
 *   - The contract writes the parts of the swap that move money: amount in, payer,
 *     recipient, the pool and the minimum. Afterwards it checks exactly the order's tokens
 *     left, nothing was left behind in the router, and the owner nets at least their
 *     minimum. Otherwise everything reverts.
 *   - Users can cancel at any time, even while this contract is paused. (The stock token's
 *     issuer can pause or restrict its own token; no contract can override that.)
 *   - The protocol fee is capped at 1% and is taken only from executed orders.
 *
 *  What the minimum means: like any limit order, the owner is guaranteed at least their
 *  minimum, not the best market price. Among approved pools the keeper sends to the one
 *  that pays the owner most.
 *
 *  Not audited yet. Get a professional audit before holding significant funds.
 */
contract StockGainsOrderBook is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Status {
        None,
        Active,
        Executed,
        Cancelled
    }

    struct Order {
        address owner;
        address tokenIn; // stock token being sold
        address tokenOut; // token received (e.g. USDG)
        uint128 amountIn; // stock tokens held for this order
        uint128 minAmountOut; // gain target: minimum the owner must receive, after fees
        uint64 createdAt;
        uint64 expiry; // 0 = never expires
        uint64 closedAt; // when executed or cancelled
        Status status;
        uint128 amountOut; // paid to the owner (executed orders only)
    }

    uint16 public constant MAX_FEE_BPS = 100; // 1%
    uint256 private constant ADDR = 20;
    uint256 private constant HOP = 23; // 3-byte fee + 20-byte address

    /// @notice Route kinds the keeper can choose from.
    uint8 public constant ROUTE_V3 = 0; // route = Uniswap v3 path bytes; every hop must be an approved pool
    uint8 public constant ROUTE_V4 = 1; // route = abi.encode(PoolKey) of an approved v4 pool
    uint8 public constant ROUTE_V4_LATEST = 2; // same pool, for newer v4 routers (extra price-limit field)

    /// @notice How long a newly announced pool waits before it can be used.
    uint64 public constant POOL_DELAY = 1 days;

    // UniversalRouter commands and v4 router actions (stable across Uniswap releases).
    bytes1 private constant CMD_V3_SWAP_EXACT_IN = 0x00;
    bytes1 private constant CMD_V4_SWAP = 0x10;
    bytes1 private constant ACT_SWAP_EXACT_IN_SINGLE = 0x06;
    bytes1 private constant ACT_SETTLE = 0x0b;
    bytes1 private constant ACT_TAKE_ALL = 0x0f;

    IUniversalRouter public immutable swapRouter;

    address public keeper;
    address public feeRecipient;
    uint16 public feeBps;

    uint256 public nextOrderId = 1;
    mapping(uint256 => Order) private _orders;
    mapping(address => uint256[]) private _ordersOf;
    mapping(address => bool) public isTokenAllowed;

    struct PoolKey {
        address currency0;
        address currency1;
        uint24 fee;
        int24 tickSpacing;
        address hooks;
    }

    /// @notice Pool id => time from which it may be used (0 = not approved).
    mapping(bytes32 => uint64) public poolUsableFrom;
    PoolKey[] private _v4Pools; // every v4 pool ever announced (for the keeper to read)

    uint256[] private _active;
    mapping(uint256 => uint256) private _activeIndexPlusOne;

    event OrderCreated(
        uint256 indexed id,
        address indexed owner,
        address indexed tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 minAmountOut,
        uint64 expiry
    );
    event OrderUpdated(uint256 indexed id, uint256 amountIn, uint256 minAmountOut);
    event OrderCancelled(uint256 indexed id, address indexed owner, uint256 amountReturned);
    event OrderExecuted(
        uint256 indexed id,
        address indexed owner,
        uint256 amountIn,
        uint256 received,
        uint256 fee,
        uint256 paidToOwner
    );
    event KeeperSet(address indexed keeper);
    event TokenSet(address indexed token, bool allowed);
    event FeeSet(address indexed recipient, uint16 bps);
    event V3PoolAnnounced(bytes32 indexed poolId, address tokenA, address tokenB, uint24 fee, uint64 usableFrom);
    event V4PoolAnnounced(bytes32 indexed poolId, PoolKey key, uint64 usableFrom);
    event PoolDisabled(bytes32 indexed poolId);

    error NotOrderOwner();
    error NotKeeper();
    error NotActive();
    error Expired();
    error TokenNotAllowed();
    error InvalidAmount();
    error InvalidExpiry();
    error InvalidPath();
    error FeeTooHigh();
    error ZeroAddress();
    error BelowMinimum(uint256 paidToOwner, uint256 minAmountOut);
    error PoolNotApproved(bytes32 poolId);
    error NotExpired();

    constructor(address initialOwner, address swapRouter_, address keeper_, address feeRecipient_, uint16 feeBps_)
        Ownable(initialOwner)
    {
        if (swapRouter_ == address(0) || keeper_ == address(0) || feeRecipient_ == address(0)) revert ZeroAddress();
        if (feeBps_ > MAX_FEE_BPS) revert FeeTooHigh();
        swapRouter = IUniversalRouter(swapRouter_);
        keeper = keeper_;
        feeRecipient = feeRecipient_;
        feeBps = feeBps_;
        emit KeeperSet(keeper_);
        emit FeeSet(feeRecipient_, feeBps_);
    }

    // ------------------------------------------------------------------ users

    /// @notice Deposit `amountIn` of `tokenIn` and set the minimum `tokenOut` you will accept.
    /// @dev Approve this contract for `amountIn` of `tokenIn` first.
    function createOrder(address tokenIn, address tokenOut, uint128 amountIn, uint128 minAmountOut, uint64 expiry)
        external
        whenNotPaused
        nonReentrant
        returns (uint256 id)
    {
        if (!isTokenAllowed[tokenIn] || !isTokenAllowed[tokenOut] || tokenIn == tokenOut) revert TokenNotAllowed();
        if (amountIn == 0 || minAmountOut == 0) revert InvalidAmount();
        if (expiry != 0 && expiry <= block.timestamp) revert InvalidExpiry();

        _pullExact(tokenIn, msg.sender, amountIn);

        id = nextOrderId++;
        _orders[id] = Order({
            owner: msg.sender,
            tokenIn: tokenIn,
            tokenOut: tokenOut,
            amountIn: amountIn,
            minAmountOut: minAmountOut,
            createdAt: uint64(block.timestamp),
            expiry: expiry,
            closedAt: 0,
            status: Status.Active,
            amountOut: 0
        });
        _ordersOf[msg.sender].push(id);
        _addActive(id);

        emit OrderCreated(id, msg.sender, tokenIn, tokenOut, amountIn, minAmountOut, expiry);
    }

    /// @notice Change the amount and/or minimum of your active order.
    function updateOrder(uint256 id, uint128 newAmountIn, uint128 newMinAmountOut) external nonReentrant {
        Order storage o = _ownedActive(id);
        if (newAmountIn == 0 || newMinAmountOut == 0) revert InvalidAmount();

        uint128 old = o.amountIn;
        o.amountIn = newAmountIn;
        o.minAmountOut = newMinAmountOut;

        if (newAmountIn > old) {
            _requireNotPaused();
            _pullExact(o.tokenIn, msg.sender, newAmountIn - old);
        } else if (newAmountIn < old) {
            IERC20(o.tokenIn).safeTransfer(msg.sender, old - newAmountIn);
        }
        emit OrderUpdated(id, newAmountIn, newMinAmountOut);
    }

    /// @notice Cancel your order and get every token back. Always available, even when paused.
    function cancelOrder(uint256 id) external nonReentrant {
        _refund(id, _ownedActive(id));
    }

    /// @notice Anyone may close an expired order; the tokens go back to its owner.
    function cancelExpired(uint256 id) external nonReentrant {
        Order storage o = _orders[id];
        if (o.status != Status.Active) revert NotActive();
        if (o.expiry == 0 || block.timestamp <= o.expiry) revert NotExpired();
        _refund(id, o);
    }

    function _refund(uint256 id, Order storage o) private {
        uint128 amount = o.amountIn;
        o.status = Status.Cancelled;
        o.closedAt = uint64(block.timestamp);
        _removeActive(id);
        IERC20(o.tokenIn).safeTransfer(o.owner, amount);
        emit OrderCancelled(id, o.owner, amount);
    }

    // ----------------------------------------------------------------- keeper

    /**
     * @notice Sell an order's tokens on Uniswap once the market can pay its minimum.
     * @param kind  ROUTE_V3, ROUTE_V4 or ROUTE_V4_LATEST.
     * @param route For v3: the path tokenIn | fee | (token | fee)* | tokenOut.
     *              For v4: abi.encode(PoolKey).
     *              Only approved pools are accepted; the contract writes everything else.
     */
    function executeOrder(uint256 id, uint8 kind, bytes calldata route)
        external
        whenNotPaused
        nonReentrant
        returns (uint256 paid)
    {
        if (msg.sender != keeper) revert NotKeeper();
        Order storage o = _orders[id];
        if (o.status != Status.Active) revert NotActive();
        if (o.expiry != 0 && block.timestamp > o.expiry) revert Expired();
        if (kind == ROUTE_V3) _checkPath(route, o.tokenIn, o.tokenOut);
        else if (kind == ROUTE_V4 || kind == ROUTE_V4_LATEST) _checkV4(route, o.tokenIn, o.tokenOut);
        else revert InvalidPath();

        // Effects first.
        o.status = Status.Executed;
        o.closedAt = uint64(block.timestamp);
        _removeActive(id);

        uint256 received = _swap(o, kind, route);

        uint256 fee = (received * feeBps) / 10_000;
        paid = received - fee;
        if (paid < o.minAmountOut) revert BelowMinimum(paid, o.minAmountOut);
        o.amountOut = SafeCast.toUint128(paid);

        IERC20 tOut = IERC20(o.tokenOut);
        if (fee > 0) tOut.safeTransfer(feeRecipient, fee);
        tOut.safeTransfer(o.owner, paid);

        emit OrderExecuted(id, o.owner, o.amountIn, received, fee, paid);
    }

    /// @dev Swaps exactly the order's tokens through Uniswap and returns what actually arrived here.
    function _swap(Order storage o, uint8 kind, bytes calldata route) private returns (uint256 received) {
        IERC20 tOut = IERC20(o.tokenOut);
        uint256 outBefore = tOut.balanceOf(address(this));
        (bytes memory commands, bytes[] memory inputs) =
            _buildSwap(o.tokenIn, o.tokenOut, o.amountIn, _grossMinimum(o.minAmountOut), kind, route);
        _pay(IERC20(o.tokenIn), o.amountIn, commands, inputs);
        received = tOut.balanceOf(address(this)) - outBefore;
    }

    /// @dev Hands exactly `amountIn` to the router and runs the swap. The router pays from tokens
    ///      it holds (payerIsUser = false), so no approval is ever given to it or to Permit2.
    ///      Afterwards: exactly `amountIn` left this contract and none was left behind in the router.
    function _pay(IERC20 tIn, uint256 amountIn, bytes memory commands, bytes[] memory inputs) private {
        address router = address(swapRouter);
        uint256 inBefore = tIn.balanceOf(address(this));
        uint256 routerBefore = tIn.balanceOf(router);
        tIn.safeTransfer(router, amountIn);
        swapRouter.execute(commands, inputs, block.timestamp);
        if (inBefore - tIn.balanceOf(address(this)) != amountIn) revert InvalidAmount();
        if (tIn.balanceOf(router) != routerBefore) revert InvalidAmount();
    }

    /// @dev Builds the UniversalRouter call. Amount in, payer, recipient and minimum are set here,
    ///      never by the keeper.
    function _buildSwap(address tokenIn, address tokenOut, uint256 amountIn, uint256 grossMin, uint8 kind, bytes calldata route)
        private
        view
        returns (bytes memory commands, bytes[] memory inputs)
    {
        inputs = new bytes[](1);
        if (kind == ROUTE_V3) {
            commands = abi.encodePacked(CMD_V3_SWAP_EXACT_IN);
            // (recipient, amountIn, amountOutMin, path, payerIsUser)
            inputs[0] = abi.encode(address(this), amountIn, grossMin, route, false);
        } else {
            PoolKey memory key = abi.decode(route, (PoolKey));
            bool zeroForOne = key.currency0 == tokenIn;
            commands = abi.encodePacked(CMD_V4_SWAP);
            bytes memory actions = abi.encodePacked(ACT_SWAP_EXACT_IN_SINGLE, ACT_SETTLE, ACT_TAKE_ALL);
            bytes[] memory params = new bytes[](3);
            // ExactInputSingleParams. v4-periphery 1.x: (key, zeroForOne, amountIn, amountOutMinimum, hookData).
            // Newer releases add uint256 minHopPriceX36 before hookData; 0 = no extra limit.
            params[0] = kind == ROUTE_V4
                ? abi.encode(V4Single(key, zeroForOne, uint128(amountIn), SafeCast.toUint128(grossMin), ""))
                : abi.encode(V4SingleLatest(key, zeroForOne, uint128(amountIn), SafeCast.toUint128(grossMin), 0, ""));
            params[1] = abi.encode(tokenIn, amountIn, false); // pay exactly amountIn from the router's balance
            params[2] = abi.encode(tokenOut, grossMin); // everything out goes to this contract, at least grossMin
            inputs[0] = abi.encode(actions, params);
        }
    }

    struct V4Single {
        PoolKey poolKey;
        bool zeroForOne;
        uint128 amountIn;
        uint128 amountOutMinimum;
        bytes hookData;
    }

    struct V4SingleLatest {
        PoolKey poolKey;
        bool zeroForOne;
        uint128 amountIn;
        uint128 amountOutMinimum;
        uint256 minHopPriceX36;
        bytes hookData;
    }

    // ------------------------------------------------------------------ admin
    // None of these can move, redirect or block withdrawal of users' tokens.

    function setKeeper(address k) external onlyOwner {
        if (k == address(0)) revert ZeroAddress();
        keeper = k;
        emit KeeperSet(k);
    }

    /// @notice Allow-list tokens that new orders may use. Existing orders can always be cancelled.
    function setToken(address token, bool allowed) external onlyOwner {
        if (token == address(0)) revert ZeroAddress();
        isTokenAllowed[token] = allowed;
        emit TokenSet(token, allowed);
    }

    function setFee(address recipient, uint16 bps) external onlyOwner {
        if (recipient == address(0)) revert ZeroAddress();
        if (bps > MAX_FEE_BPS) revert FeeTooHigh();
        feeRecipient = recipient;
        feeBps = bps;
        emit FeeSet(recipient, bps);
    }

    /// @notice Approve a Uniswap v3 pool (by its two tokens and fee tier).
    ///         Usable after POOL_DELAY, or immediately while no order has ever been placed.
    function announceV3Pool(address tokenA, address tokenB, uint24 fee) external onlyOwner {
        if (tokenA == address(0) || tokenB == address(0) || tokenA == tokenB) revert ZeroAddress();
        bytes32 id = v3PoolId(tokenA, tokenB, fee);
        uint64 from = _usableFrom();
        poolUsableFrom[id] = from;
        emit V3PoolAnnounced(id, tokenA, tokenB, fee, from);
    }

    /// @notice Approve a Uniswap v4 pool (its full PoolKey, including the hook contract).
    function announceV4Pool(PoolKey calldata key) external onlyOwner {
        if (key.currency0 == address(0) || uint160(key.currency0) >= uint160(key.currency1)) revert InvalidPath();
        bytes32 id = v4PoolId(key);
        uint64 from = _usableFrom();
        if (poolUsableFrom[id] == 0) _v4Pools.push(key);
        poolUsableFrom[id] = from;
        emit V4PoolAnnounced(id, key, from);
    }

    /// @notice Stop using a pool. Takes effect immediately.
    function disablePool(bytes32 id) external onlyOwner {
        poolUsableFrom[id] = 0;
        emit PoolDisabled(id);
    }

    /// @notice Stops new orders and executions. Cancelling always keeps working.
    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    /// @dev Disabled so the contract can never be left without an owner able to pause it.
    function renounceOwnership() public view override onlyOwner {
        revert("Renounce disabled");
    }

    // ------------------------------------------------------------------ views

    function getOrder(uint256 id) external view returns (Order memory) {
        return _orders[id];
    }

    function ordersOf(address user) external view returns (uint256[] memory) {
        return _ordersOf[user];
    }

    function activeOrderCount() external view returns (uint256) {
        return _active.length;
    }

    /// @notice Page through active order IDs (for the keeper).
    function activeOrders(uint256 offset, uint256 limit) external view returns (uint256[] memory ids) {
        uint256 n = _active.length;
        if (offset >= n) return new uint256[](0);
        uint256 end = limit > n - offset ? n : offset + limit;
        ids = new uint256[](end - offset);
        for (uint256 i = offset; i < end; i++) ids[i - offset] = _active[i];
    }

    function v3PoolId(address tokenA, address tokenB, uint24 fee) public pure returns (bytes32) {
        (address t0, address t1) = tokenA < tokenB ? (tokenA, tokenB) : (tokenB, tokenA);
        return keccak256(abi.encode(uint8(3), t0, t1, fee));
    }

    function v4PoolId(PoolKey memory key) public pure returns (bytes32) {
        return keccak256(abi.encode(uint8(4), key));
    }

    function isPoolUsable(bytes32 id) public view returns (bool) {
        uint64 from = poolUsableFrom[id];
        return from != 0 && block.timestamp >= from;
    }

    /// @notice Every v4 pool ever announced (check isPoolUsable for each).
    function v4Pools() external view returns (PoolKey[] memory) {
        return _v4Pools;
    }

    /// @notice Minimum the swap itself must return so the owner still nets `minOut` after the fee.
    function grossMinimum(uint256 minOut) external view returns (uint256) {
        return _grossMinimum(minOut);
    }

    // ---------------------------------------------------------------- helpers

    function _grossMinimum(uint256 minOut) private view returns (uint256) {
        uint256 keep = 10_000 - feeBps;
        return (minOut * 10_000 + keep - 1) / keep; // round up
    }

    function _ownedActive(uint256 id) private view returns (Order storage o) {
        o = _orders[id];
        if (o.status != Status.Active) revert NotActive();
        if (o.owner != msg.sender) revert NotOrderOwner();
    }

    /// @dev Rejects fee-on-transfer tokens so every order is fully backed.
    function _pullExact(address token, address from, uint256 amount) private {
        uint256 before = IERC20(token).balanceOf(address(this));
        IERC20(token).safeTransferFrom(from, address(this), amount);
        if (IERC20(token).balanceOf(address(this)) - before != amount) revert InvalidAmount();
    }

    function _checkPath(bytes calldata path, address tokenIn, address tokenOut) private view {
        uint256 len = path.length;
        if (len < ADDR + HOP || (len - ADDR) % HOP != 0) revert InvalidPath();
        if (address(bytes20(path[0:ADDR])) != tokenIn) revert InvalidPath();
        if (address(bytes20(path[len - ADDR:len])) != tokenOut) revert InvalidPath();
        for (uint256 i = 0; i + ADDR < len; i += HOP) {
            address a = address(bytes20(path[i:i + ADDR]));
            uint24 fee = uint24(bytes3(path[i + ADDR:i + ADDR + 3]));
            address b = address(bytes20(path[i + HOP:i + HOP + ADDR]));
            bytes32 id = v3PoolId(a, b, fee);
            if (!isPoolUsable(id)) revert PoolNotApproved(id);
        }
    }

    function _checkV4(bytes calldata route, address tokenIn, address tokenOut) private view {
        if (route.length != 160) revert InvalidPath();
        PoolKey memory key = abi.decode(route, (PoolKey));
        bool forward = key.currency0 == tokenIn && key.currency1 == tokenOut;
        bool backward = key.currency0 == tokenOut && key.currency1 == tokenIn;
        if (!forward && !backward) revert InvalidPath();
        bytes32 id = v4PoolId(key);
        if (!isPoolUsable(id)) revert PoolNotApproved(id);
    }

    function _usableFrom() private view returns (uint64) {
        // Before anyone has placed an order there are no funds to protect, so setup is instant.
        return nextOrderId == 1 ? uint64(block.timestamp) : uint64(block.timestamp) + POOL_DELAY;
    }

    function _addActive(uint256 id) private {
        _active.push(id);
        _activeIndexPlusOne[id] = _active.length;
    }

    function _removeActive(uint256 id) private {
        uint256 ip1 = _activeIndexPlusOne[id];
        if (ip1 == 0) return;
        uint256 last = _active.length - 1;
        if (ip1 - 1 != last) {
            uint256 moved = _active[last];
            _active[ip1 - 1] = moved;
            _activeIndexPlusOne[moved] = ip1;
        }
        _active.pop();
        delete _activeIndexPlusOne[id];
    }
}
