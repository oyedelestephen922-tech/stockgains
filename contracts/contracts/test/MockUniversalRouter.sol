// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @dev TEST ONLY. Mimics the Uniswap UniversalRouter for the two commands the order book uses:
///      V3_SWAP_EXACT_IN (0x00) and V4_SWAP (0x10, actions SWAP + SETTLE + TAKE_ALL).
///      It pays from tokens it already holds (payerIsUser = false), like the real router.
///      For v4 the mock's own swap-params format is abi.encode(currencyIn, currencyOut, amountIn).
///      `mode` lets tests simulate hostile router behaviour.
contract MockUniversalRouter {
    enum Mode {
        Honest,
        PayElsewhere, // sends proceeds to `thief`
        LeaveBehind, // only swaps half; the rest stays in the router
        IgnoreMinimum, // pays below the minimum without reverting
        Reenter // calls back into the order book during the swap
    }

    mapping(address => mapping(address => uint256)) public rate; // tokenIn => tokenOut => out per 1e18 in
    Mode public mode;
    address public thief;
    address public reenterTarget;
    bytes public reenterData;
    bytes public lastCommands;

    function setRate(address tokenIn, address tokenOut, uint256 r) external {
        rate[tokenIn][tokenOut] = r;
    }

    function setMode(Mode m, address thief_) external {
        mode = m;
        thief = thief_;
    }

    function setReenter(address target, bytes calldata data) external {
        reenterTarget = target;
        reenterData = data;
    }

    struct Swap {
        address tIn;
        address tOut;
        address to;
        uint256 amountIn;
        uint256 minOut;
    }

    function execute(bytes calldata commands, bytes[] calldata inputs, uint256 deadline) external payable {
        require(block.timestamp <= deadline, "TransactionDeadlinePassed");
        require(commands.length == 1 && inputs.length == 1, "mock: one command");
        lastCommands = commands;
        Swap memory w;
        if (commands[0] == 0x00) w = _decodeV3(inputs[0]);
        else if (commands[0] == 0x10) w = _decodeV4(inputs[0]);
        else revert("mock: command");
        _run(w);
    }

    function _decodeV3(bytes calldata input) private pure returns (Swap memory w) {
        bytes memory path;
        bool payerIsUser;
        (w.to, w.amountIn, w.minOut, path, payerIsUser) = abi.decode(input, (address, uint256, uint256, bytes, bool));
        require(!payerIsUser, "mock: payer");
        w.tIn = _addrAt(path, 0);
        w.tOut = _addrAt(path, path.length - 20);
    }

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

    /// @dev Which ExactInputSingleParams layout this "deployed router" understands.
    bool public latestLayout;

    function setLatestLayout(bool v) external {
        latestLayout = v;
    }

    function _decodeV4(bytes calldata input) private view returns (Swap memory w) {
        (bytes memory actions, bytes[] memory params) = abi.decode(input, (bytes, bytes[]));
        require(actions.length == 3 && actions[0] == 0x06 && actions[1] == 0x0b && actions[2] == 0x0f, "mock: actions");
        PoolKey memory key;
        bool zeroForOne;
        uint256 swapIn;
        if (latestLayout) {
            require(params[0].length == 384, "mock: layout");
            V4SingleLatest memory p = abi.decode(params[0], (V4SingleLatest));
            (key, zeroForOne, swapIn) = (p.poolKey, p.zeroForOne, p.amountIn);
        } else {
            require(params[0].length == 352, "mock: layout");
            V4Single memory p = abi.decode(params[0], (V4Single));
            (key, zeroForOne, swapIn) = (p.poolKey, p.zeroForOne, p.amountIn);
        }
        (address sIn, address sOut) = zeroForOne ? (key.currency0, key.currency1) : (key.currency1, key.currency0);
        (address settleCur, uint256 settleAmt, bool payerIsUser) = abi.decode(params[1], (address, uint256, bool));
        (address takeCur, uint256 takeMin) = abi.decode(params[2], (address, uint256));
        require(!payerIsUser, "mock: payer");
        require(sIn == settleCur && sOut == takeCur && swapIn == settleAmt, "CurrencyNotSettled");
        w = Swap(sIn, sOut, msg.sender, settleAmt, takeMin); // TAKE_ALL pays msgSender
    }

    function _run(Swap memory w) private {
        uint256 used = mode == Mode.LeaveBehind ? w.amountIn / 2 : w.amountIn;
        require(IERC20(w.tIn).balanceOf(address(this)) >= used, "mock: not paid");
        if (mode == Mode.Reenter) {
            (bool ok, bytes memory ret) = reenterTarget.call(reenterData);
            if (!ok) {
                assembly {
                    revert(add(ret, 32), mload(ret))
                }
            }
        }
        // "Consume" the input the way a pool would.
        IERC20(w.tIn).transfer(address(0xdead), used);
        uint256 out = (w.amountIn * rate[w.tIn][w.tOut]) / 1e18;
        if (mode != Mode.IgnoreMinimum) require(out >= w.minOut, "V3TooLittleReceived");
        IERC20(w.tOut).transfer(mode == Mode.PayElsewhere ? thief : w.to, out);
    }

    function _addrAt(bytes memory b, uint256 i) private pure returns (address a) {
        assembly {
            a := shr(96, mload(add(add(b, 32), i)))
        }
    }
}

/// @dev TEST ONLY. Takes a 1% cut on every transfer.
contract MockFeeOnTransferToken is ERC20 {
    constructor() ERC20("Fee Token", "FEE") {
        _mint(msg.sender, 1e24);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            uint256 cut = value / 100;
            super._update(from, address(0xdead), cut);
            super._update(from, to, value - cut);
        } else {
            super._update(from, to, value);
        }
    }
}

/// @dev TEST ONLY. Stand-in for the Uniswap v3 factory's getPool.
contract MockV3Factory {
    mapping(bytes32 => address) public pools;

    function setPool(address a, address b, uint24 fee, address pool) external {
        pools[keccak256(abi.encode(a, b, fee))] = pool;
        pools[keccak256(abi.encode(b, a, fee))] = pool;
    }

    function getPool(address a, address b, uint24 fee) external view returns (address) {
        return pools[keccak256(abi.encode(a, b, fee))];
    }
}

/// @dev TEST ONLY. Stand-in for Uniswap v4's StateView lens: every pool looks initialized and liquid.
contract MockStateView {
    function getSlot0(bytes32) external pure returns (uint160, int24, uint24, uint24) {
        return (uint160(1) << 96, 0, 0, 3000);
    }

    function getLiquidity(bytes32) external pure returns (uint128) {
        return 1e18;
    }
}
