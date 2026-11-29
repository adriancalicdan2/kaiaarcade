# KAIA Arcade

A collection of browser-based pixel games with shared player profiles, play counts, and high scores.

## Run on a local network

```sh
python3 arcade/server.py
```

Open the network URL printed in the terminal on every device connected to the same Wi-Fi network.

## Deploy on Netlify

The project is set up for Netlify Functions and Netlify Blobs, so cross-device stats persist after deployment.

```sh
npm install
npx netlify login
npx netlify deploy --build --prod
```

The Netlify build publishes the generated `dist` folder and deploys the shared-stat function from `netlify/functions`.
