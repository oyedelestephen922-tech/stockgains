// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "./interfaces/ISwapRouter.sol";
import "./interfaces/IPriceOracle.sol";

/**
 * @title MockSwapRouter
 * @notice Testnet swap router simulating DEX liquidity based on real-time oracle prices.
 */
contract MockSwapRouter is ISwapRouter, Ownable {
    using SafeERC20 for IERC20;

    IPriceOracle public immutable oracle;

    event SwapExecuted(
        address indexed sender,
        address indexed tokenIn,
        address indexed tokenOut,
        uint256 amountIn,
        uint256 amountOut,
        address to
    );

    constructor(address _oracle) Ownable(msg.sender) {
        require(_oracle != address(0), "Invalid oracle");
        oracle = IPriceOracle(_oracle);
    }

    /**
     * @notice Swaps tokens based on oracle pricing.
     */
    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address tokenIn,
        address tokenOut,
        address to
    ) external override returns (uint256 amountOut) {
        require(amountIn > 0, "amountIn must be > 0");
        require(to != address(0), "Invalid recipient");

        // Transfer tokenIn from sender to this router
        IERC20(tokenIn).safeTransferFrom(msg.sender, address(this), amountIn);

        // Fetch prices (8 decimals USD)
        (uint256 priceIn, ) = oracle.getPrice(tokenIn);
        (uint256 priceOut, ) = oracle.getPrice(tokenOut);

        uint8 decimalsIn = IERC20Metadata(tokenIn).decimals();
        uint8 decimalsOut = IERC20Metadata(tokenOut).decimals();

        // Calculate amountOut:
        // valueInUSD = (amountIn * priceIn) / 10^decimalsIn
        // amountOut = (valueInUSD * 10^decimalsOut) / priceOut
        uint256 valueInUSD = (amountIn * priceIn) / (10 ** decimalsIn);
        amountOut = (valueInUSD * (10 ** decimalsOut)) / priceOut;

        require(amountOut >= amountOutMin, "Slippage exceeded");

        // Ensure router has sufficient balance; if mock, mint or transfer
        uint256 routerBal = IERC20(tokenOut).balanceOf(address(this));
        if (routerBal < amountOut) {
            // If it's a mintable mock, try calling faucet
            (bool success, ) = tokenOut.call(
                abi.encodeWithSignature("faucet(address,uint256)", address(this), amountOut - routerBal + 1000 * (10 ** decimalsOut))
            );
            // If faucet succeeded or balance is now enough:
            require(success || IERC20(tokenOut).balanceOf(address(this)) >= amountOut, "Insufficient router liquidity");
        }

        IERC20(tokenOut).safeTransfer(to, amountOut);

        emit SwapExecuted(msg.sender, tokenIn, tokenOut, amountIn, amountOut, to);
    }

    /**
     * @notice Admin can withdraw any liquidity if needed.
     */
    function withdraw(address token, uint256 amount) external onlyOwner {
        IERC20(token).safeTransfer(msg.sender, amount);
    }
}
