import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect } from 'chai';
import { artifacts, ethers } from 'hardhat';

describe('generated contract ABIs', () => {
  it('exports the compiled GatePayments ABI, not another contract ABI', async () => {
    const generated = JSON.parse(await readFile(resolve(process.cwd(), 'abi/GatePayments.json'), 'utf8'));
    const compiled = await artifacts.readArtifact('GatePayments');
    expect(generated).to.deep.equal(compiled.abi);
    const contractInterface = new ethers.Interface(generated);
    for (const signature of [
      'registerListing(bytes32,uint256)',
      'purchase(bytes32)',
      'updateListingPrice(bytes32,uint256)',
      'setListingActive(bytes32,bool)',
      'purchases(bytes32,address)',
      'listings(bytes32)',
    ]) {
      expect(contractInterface.getFunction(signature)).to.not.equal(null);
    }
    expect(contractInterface.getEvent('PurchaseCompleted(bytes32,bytes32,address,address,address,uint256,uint64)')).to.not.equal(null);
  });

  it('exports TestUSDC separately from GatePayments', async () => {
    const generated = JSON.parse(await readFile(resolve(process.cwd(), 'abi/TestUSDC.json'), 'utf8'));
    const compiled = await artifacts.readArtifact('TestUSDC');
    expect(generated).to.deep.equal(compiled.abi);
    expect(new ethers.Interface(generated).getFunction('mint(address,uint256)')).to.not.equal(null);
  });
});
