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

### Live site

Use the same Netlify address on every phone and computer:

https://kaiaarcade.netlify.app

The local network address (`http://192.168...:8891`) and a downloaded or `file://` copy use a different server, so their scores will not appear on the Netlify site. Open the Netlify address once on the device that contains existing scores; it automatically uploads that device's saved scores. Other devices will see the shared arcade best after a few seconds.
