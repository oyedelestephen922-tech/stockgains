// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "./interfaces/IPriceOracle.sol";

/**
 * @title MockPriceOracle
 * @notice Testnet price oracle where authorized keepers or the owner can feed market prices.
 */
contract MockPriceOracle is IPriceOracle, Ownable {
    struct PriceData {
        uint256 price;     // 8 decimals (e.g., $100.00 = 10000000000)
        uint256 updatedAt;
    }

    mapping(address => PriceData) public prices;
    mapping(address => bool) public isKeeper;

    event PriceUpdated(address indexed token, uint256 price, uint256 timestamp);
    event KeeperStatusChanged(address indexed keeper, bool status);

    modifier onlyKeeperOrOwner() {
        require(msg.sender == owner() || isKeeper[msg.sender], "Not keeper or owner");
        _;
    }

    constructor() Ownable(msg.sender) {}

    function setKeeper(address keeper, bool status) external onlyOwner {
        isKeeper[keeper] = status;
        emit KeeperStatusChanged(keeper, status);
    }

    function setPrice(address token, uint256 price) external onlyKeeperOrOwner {
        require(price > 0, "Price must be > 0");
        prices[token] = PriceData({
            price: price,
            updatedAt: block.timestamp
        });
        emit PriceUpdated(token, price, block.timestamp);
    }

    function setMultiplePrices(address[] calldata tokens, uint256[] calldata tokenPrices) external onlyKeeperOrOwner {
        require(tokens.length == tokenPrices.length, "Mismatched arrays");
        for (uint256 i = 0; i < tokens.length; i++) {
            require(tokenPrices[i] > 0, "Price must be > 0");
            prices[tokens[i]] = PriceData({
                price: tokenPrices[i],
                updatedAt: block.timestamp
            });
            emit PriceUpdated(tokens[i], tokenPrices[i], block.timestamp);
        }
    }

    function getPrice(address token) external view override returns (uint256 price, uint256 updatedAt) {
        PriceData memory data = prices[token];
        require(data.price > 0, "Price not set for token");
        return (data.price, data.updatedAt);
    }
}
