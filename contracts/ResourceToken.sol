// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";

contract ResourceToken is ERC721 {

    enum Rarity {
        Common,
        Rare,
        Epic,
        Legendary
    }

    struct Resource {
        Rarity rarity;
        uint256 createdAt;
    }

    uint256 nextTokenId = 1;

    mapping(uint256 => Resource) resources;

    constructor() ERC721("ResourceToken", "RSC") {}

    function mintCommon() external {
        uint256 tokenId = nextTokenId;
        nextTokenId++;

        resources[tokenId] = Resource({
            rarity: Rarity.Common,
            createdAt: block.timestamp
        });

        _mint(msg.sender, tokenId);
    }
}