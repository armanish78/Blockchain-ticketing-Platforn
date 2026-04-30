// SPDX-License-Identifier: MIT
pragma solidity ^0.8.17;

import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract TicketNFT is ERC721URIStorage, Ownable {
    // Store a metadata hash (e.g., keccak256 of metadata JSON) for on-chain verification
    mapping(uint256 => string) public metadataHash;

    // Mapping of authorized minters (platform wallets that can mint)
    mapping(address => bool) public authorizedMinters;

    constructor(
        string memory name_,
        string memory symbol_
    ) ERC721(name_, symbol_) Ownable(msg.sender) {
        // msg.sender will be the initial owner of the contract
    }

    // Add an authorized minter (only owner can call this)
    function addMinter(address minter) public onlyOwner {
        authorizedMinters[minter] = true;
    }

    // Remove an authorized minter (only owner can call this)
    function removeMinter(address minter) public onlyOwner {
        authorizedMinters[minter] = false;
    }

    // Mint a new token. Can be called by owner OR authorized minters.
    function mint(
        address to,
        uint256 tokenId,
        string memory tokenURI_,
        string memory metadataHash_
    ) public {
        require(
            msg.sender == owner() || authorizedMinters[msg.sender],
            "TicketNFT: caller is not owner or authorized minter"
        );
        _safeMint(to, tokenId);
        _setTokenURI(tokenId, tokenURI_);
        metadataHash[tokenId] = metadataHash_;
    }
}
