import path from "node:path";

/** @type {import("next").NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The app uses wallet sign-in only; send any old login links to the app.
  async redirects() {
    const toDashboard = ["/login", "/signup", "/forgot-password", "/reset-password", "/verify-email", "/profile"].map((source) => ({
      source,
      destination: "/dashboard",
      permanent: false,
    }));
    // Wells and Borrow Desk were removed before launch.
    const removed = ["/wells", "/wells/:path*", "/borrow", "/borrow/:path*"].map((source) => ({
      source,
      destination: "/gain-orders",
      permanent: false,
    }));
    return [...toDashboard, ...removed];
  },
  webpack: (config) => {
    // Load only the WalletConnect connector file. Importing "wagmi/connectors"
    // would pull in every wallet SDK (Coinbase, Base, Safe, ...) we don't use.
    config.resolve.alias["@gs/walletconnect-connector"] = path.resolve(
      process.cwd(),
      "node_modules/@wagmi/connectors/dist/esm/walletConnect.js"
    );
    // Optional logger/storage deps that WalletConnect references but never needs in the browser.
    config.externals.push("pino-pretty", "lokijs", "encoding");
    return config;
  },
};
export default nextConfig;
