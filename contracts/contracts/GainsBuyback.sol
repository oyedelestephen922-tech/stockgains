// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";

interface IUniversalRouterB {
    function execute(bytes calldata commands, bytes[] calldata inputs, uint256 deadline) external payable;
}

/**
 * @title  StockGains: GainsBuyback
 * @notice Turns StockGains protocol fees into burned $GAINS.
 *
 *  The order book sends its fee (a stablecoin: USDG on Ink) here. In this contract that fee
 *  token is called `usdc`. The operator (StockGains keeper) uses it to buy
 *  $GAINS on Uniswap and every $GAINS bought is sent to the dead address in the same transaction.
 *
 *  Guarantees, enforced in code:
 *   - The fee stablecoin here can only leave through a buy. There is no withdraw of it, by anyone.
 *   - Every $GAINS this contract receives is burned in the same transaction.
 *   - $GAINS is set once and can never be changed.
 *   - Buys use one Uniswap route set by the owner. Once a route exists, a new one only takes
 *     effect 24 hours after it's announced on-chain.
 *   - Each buy is capped (maxPerBuy) and must receive at least the caller's minimum, so a bad
 *     price can't swallow the whole fee balance at once.
 *
 *  Not audited.
 */
contract GainsBuyback is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    address public constant DEAD = 0x000000000000000000000000000000000000dEaD;
    uint64 public constant ROUTE_DELAY = 1 days;

    uint8 public constant ROUTE_V3 = 0; // route = v3 path USDC | fee | (token | fee)* | GAINS
    uint8 public constant ROUTE_V4 = 1; // route = abi.encode(PoolKey), v4 router params layout 1.x
    uint8 public constant ROUTE_V4_LATEST = 2; // same pool, newer v4 router layout (minHopPriceX36)

    bytes1 private constant CMD_V3_SWAP_EXACT_IN = 0x00;
    bytes1 private constant CMD_V4_SWAP = 0x10;
    bytes1 private constant ACT_SWAP_EXACT_IN_SINGLE = 0x06;
    bytes1 private constant ACT_SETTLE = 0x0b;
    bytes1 private constant ACT_TAKE_ALL = 0x0f;
    uint256 private constant ADDR = 20;
    uint256 private constant HOP = 23;

    struct PoolKey {
        address currency0;
        address currency1;
        uint24 fee;
        int24 tickSpacing;
        address hooks;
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

    IUniversalRouterB public immutable swapRouter;
    IERC20 public immutable usdc;
    IERC20 public gains;

    address public operator;
    uint256 public maxPerBuy;

    uint8 public routeKind;
    bytes public route;
    uint8 public pendingKind;
    bytes public pendingRoute;
    uint64 public pendingFrom; // 0 = nothing pending

    uint256 public totalUsdcSpent;
    uint256 public totalGainsBurned;

    event GainsSet(address gains);
    event OperatorSet(address operator);
    event MaxPerBuySet(uint256 amount);
    event RouteAnnounced(uint8 kind, bytes route, uint64 usableFrom);
    event RouteActivated(uint8 kind, bytes route);
    event BoughtAndBurned(uint256 usdcIn, uint256 gainsBurned);

    error NotOperator();
    error ZeroAddress();
    error GainsAlreadySet();
    error GainsNotSet();
    error NoRoute();
    error InvalidRoute();
    error InvalidAmount();
    error TooEarly();
    error BelowMinimum(uint256 received, uint256 minimum);
    error CannotRescue();

    constructor(address initialOwner, address swapRouter_, address usdc_, address operator_, uint256 maxPerBuy_)
        Ownable(initialOwner)
    {
        if (swapRouter_ == address(0) || usdc_ == address(0) || operator_ == address(0)) revert ZeroAddress();
        if (maxPerBuy_ == 0) revert InvalidAmount();
        swapRouter = IUniversalRouterB(swapRouter_);
        usdc = IERC20(usdc_);
        operator = operator_;
        maxPerBuy = maxPerBuy_;
    }

    // ------------------------------------------------------------------ buy & burn

    /**
     * @notice Spend up to `amountIn` USDC buying $GAINS, and burn every $GAINS received.
     * @param amountIn     USDC to spend (capped by maxPerBuy and the balance).
     * @param minGainsOut  Fewest $GAINS to accept; the whole call reverts below it.
     */
    function buyAndBurn(uint256 amountIn, uint256 minGainsOut) external nonReentrant returns (uint256 burned) {
        if (msg.sender != operator) revert NotOperator();
        if (address(gains) == address(0)) revert GainsNotSet();
        if (route.length == 0) revert NoRoute();
        if (amountIn == 0 || minGainsOut == 0 || amountIn > maxPerBuy || amountIn > usdc.balanceOf(address(this)))
            revert InvalidAmount();

        uint256 gainsBefore = gains.balanceOf(address(this));
        (bytes memory commands, bytes[] memory inputs) = _buildSwap(amountIn, minGainsOut);
        _pay(amountIn, commands, inputs);
        uint256 received = gains.balanceOf(address(this)) - gainsBefore;
        if (received < minGainsOut) revert BelowMinimum(received, minGainsOut);

        // Burn everything held, including any $GAINS someone sent here directly.
        burned = gains.balanceOf(address(this));
        gains.safeTransfer(DEAD, burned);
        totalUsdcSpent += amountIn;
        totalGainsBurned += burned;
        emit BoughtAndBurned(amountIn, burned);
    }

    function _pay(uint256 amountIn, bytes memory commands, bytes[] memory inputs) private {
        address router = address(swapRouter);
        uint256 inBefore = usdc.balanceOf(address(this));
        uint256 routerBefore = usdc.balanceOf(router);
        usdc.safeTransfer(router, amountIn);
        swapRouter.execute(commands, inputs, block.timestamp);
        if (inBefore - usdc.balanceOf(address(this)) != amountIn) revert InvalidAmount();
        if (usdc.balanceOf(router) != routerBefore) revert InvalidAmount();
    }

    function _buildSwap(uint256 amountIn, uint256 minOut)
        private
        view
        returns (bytes memory commands, bytes[] memory inputs)
    {
        inputs = new bytes[](1);
        bytes memory r = route;
        if (routeKind == ROUTE_V3) {
            commands = abi.encodePacked(CMD_V3_SWAP_EXACT_IN);
            inputs[0] = abi.encode(address(this), amountIn, minOut, r, false);
        } else {
            PoolKey memory key = abi.decode(r, (PoolKey));
            bool zeroForOne = key.currency0 == address(usdc);
            commands = abi.encodePacked(CMD_V4_SWAP);
            bytes memory actions = abi.encodePacked(ACT_SWAP_EXACT_IN_SINGLE, ACT_SETTLE, ACT_TAKE_ALL);
            bytes[] memory params = new bytes[](3);
            params[0] = routeKind == ROUTE_V4
                ? abi.encode(V4Single(key, zeroForOne, SafeCast.toUint128(amountIn), SafeCast.toUint128(minOut), ""))
                : abi.encode(V4SingleLatest(key, zeroForOne, SafeCast.toUint128(amountIn), SafeCast.toUint128(minOut), 0, ""));
            params[1] = abi.encode(address(usdc), amountIn, false);
            params[2] = abi.encode(address(gains), minOut);
            inputs[0] = abi.encode(actions, params);
        }
    }

    // ------------------------------------------------------------------ admin

    /// @notice Set the $GAINS token. Can be done once and never changed.
    function setGains(address gains_) external onlyOwner {
        if (address(gains) != address(0)) revert GainsAlreadySet();
        if (gains_ == address(0) || gains_ == address(usdc)) revert ZeroAddress();
        gains = IERC20(gains_);
        emit GainsSet(gains_);
    }

    /// @notice Announce the Uniswap route for buys. The first route is active at once; later ones after 24h.
    function setRoute(uint8 kind, bytes calldata route_) external onlyOwner {
        if (address(gains) == address(0)) revert GainsNotSet();
        _checkRoute(kind, route_);
        if (route.length == 0) {
            routeKind = kind;
            route = route_;
            emit RouteActivated(kind, route_);
            return;
        }
        pendingKind = kind;
        pendingRoute = route_;
        pendingFrom = uint64(block.timestamp) + ROUTE_DELAY;
        emit RouteAnnounced(kind, route_, pendingFrom);
    }

    /// @notice Switch to the announced route once its delay has passed. Anyone may call this.
    function activateRoute() external {
        if (pendingFrom == 0 || block.timestamp < pendingFrom) revert TooEarly();
        routeKind = pendingKind;
        route = pendingRoute;
        pendingFrom = 0;
        delete pendingRoute;
        emit RouteActivated(routeKind, route);
    }

    function setOperator(address o) external onlyOwner {
        if (o == address(0)) revert ZeroAddress();
        operator = o;
        emit OperatorSet(o);
    }

    function setMaxPerBuy(uint256 amount) external onlyOwner {
        if (amount == 0) revert InvalidAmount();
        maxPerBuy = amount;
        emit MaxPerBuySet(amount);
    }

    /// @notice Return tokens sent here by mistake. USDC (fees) and $GAINS (burned) can never be taken out.
    function rescueToken(address token, address to) external onlyOwner {
        if (token == address(usdc) || token == address(gains)) revert CannotRescue();
        if (to == address(0)) revert ZeroAddress();
        IERC20(token).safeTransfer(to, IERC20(token).balanceOf(address(this)));
    }

    function renounceOwnership() public pure override {
        revert("Renounce disabled");
    }

    // ------------------------------------------------------------------ views

    function usdcBalance() external view returns (uint256) {
        return usdc.balanceOf(address(this));
    }

    // ------------------------------------------------------------------ internal

    function _checkRoute(uint8 kind, bytes calldata r) private view {
        address tIn = address(usdc);
        address tOut = address(gains);
        if (kind == ROUTE_V3) {
            uint256 len = r.length;
            if (len < ADDR + HOP || (len - ADDR) % HOP != 0) revert InvalidRoute();
            if (address(bytes20(r[0:ADDR])) != tIn || address(bytes20(r[len - ADDR:len])) != tOut) revert InvalidRoute();
        } else if (kind == ROUTE_V4 || kind == ROUTE_V4_LATEST) {
            if (r.length != 160) revert InvalidRoute();
            PoolKey memory key = abi.decode(r, (PoolKey));
            bool ok = (key.currency0 == tIn && key.currency1 == tOut) || (key.currency0 == tOut && key.currency1 == tIn);
            if (!ok) revert InvalidRoute();
        } else {
            revert InvalidRoute();
        }
    }
}
