import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    qualities: [75, 82],
  },
  async redirects() {
    // The game is a static bundle in public/game with relative asset paths; the
    // browser only resolves those against /game/ from the /game/index.html URL.
    return [{ source: "/game", destination: "/game/index.html", permanent: false }];
  },
};

export default nextConfig;
