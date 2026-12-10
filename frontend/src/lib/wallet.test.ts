import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectWallet } from './wallet';
import { LOCAL_HARDHAT_CHAIN_ID } from './network';

describe('connectWallet', () => {
  afterEach(() => {
    delete window.ethereum;
  });

  it('requests an account and switches to Polygon Amoy before returning it', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(['0x0000000000000000000000000000000000000001'])
      .mockResolvedValueOnce('0x1')
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('0x13882');
    window.ethereum = { request };
    await expect(connectWallet()).resolves.toBe('0x0000000000000000000000000000000000000001');
    expect(request).toHaveBeenCalledWith({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x13882' }] });
  });

  it('does not continue if the wallet remains on the wrong network', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(['0x0000000000000000000000000000000000000001'])
      .mockResolvedValueOnce('0x1')
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('0x1');
    window.ethereum = { request };
    await expect(connectWallet()).rejects.toThrow('Switch your wallet to Polygon Amoy');
  });

  it('switches to Local Hardhat only when local mode explicitly requests it', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(['0x0000000000000000000000000000000000000001'])
      .mockResolvedValueOnce('0x13882')
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('0x7a69');
    window.ethereum = { request };
    await expect(connectWallet(LOCAL_HARDHAT_CHAIN_ID))
      .resolves.toBe('0x0000000000000000000000000000000000000001');
    expect(request).toHaveBeenCalledWith({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: '0x7a69' }],
    });
  });
});