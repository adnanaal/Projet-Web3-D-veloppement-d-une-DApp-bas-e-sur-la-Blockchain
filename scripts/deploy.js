const { ethers } = require("hardhat");

// TODO: replace each CID with the real IPFS metadata CID before Sepolia
const catalogue = [
  ["Pigeon", "Contribuable modèle", "CID_PIGEON"],
  ["Chien", "Oublieur de justificatifs", "CID_CHIEN"],
  ["Corbeau", "Roi de l'excuse", "CID_CORBEAU"],
  ["Dauphin", "Exilé fiscal", "CID_DAUPHIN"],
  ["Chimpanzé", "Fantôme du fisc", "CID_CHIMPANZE"],
];

async function main() {
  const token = await ethers.deployContract("ResourceToken");
  await token.waitForDeployment();

  for (const [rarity, [name, level, cid]] of catalogue.entries()) {
    await (await token.setTemplate(rarity, name, level, cid)).wait();
  }

  console.log("ResourceToken:", await token.getAddress());
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
