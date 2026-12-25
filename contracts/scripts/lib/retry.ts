/**
 * Public RPCs sit behind load balancers: a read sent right after a transaction can reach a
 * server that hasn't seen that block yet and come back empty ("0x"). These helpers retry
 * reads until the network has caught up.
 */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Retry a read-only call while it fails with an empty/undecodable result or a network error. */
export async function readRetry<T>(fn: () => Promise<T>, tries = 10, delayMs = 3000): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e: any) {
      const msg = String(e?.shortMessage || e?.message || e);
      const transient =
        e?.code === "BAD_DATA" || e?.code === "NETWORK_ERROR" || e?.code === "TIMEOUT" || e?.code === "SERVER_ERROR" ||
        /could not decode result data|missing revert data|ECONNRESET|ETIMEDOUT|ENOTFOUND|socket hang up|header not found/i.test(msg);
      if (!transient || i >= tries) throw e;
      await sleep(delayMs);
    }
  }
}

/** Wait until a freshly deployed contract has code and answers `probe` (up to ~2 minutes). */
export async function waitUntilLive(provider: { getCode(a: string): Promise<string> }, address: string, probe: () => Promise<unknown>) {
  for (let i = 0; i < 40; i++) {
    try {
      if ((await provider.getCode(address)) !== "0x") {
        await probe();
        return;
      }
    } catch {
      /* not visible yet */
    }
    await sleep(3000);
  }
  throw new Error(`The contract at ${address} still isn't visible on the RPC after 2 minutes. Try again shortly.`);
}
