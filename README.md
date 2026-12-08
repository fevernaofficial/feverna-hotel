This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Local regression checks

Use Node.js 22.18 or later for these tests. Build the application first so the
tests exercise the same build mode as Vercel.

```sh
npm run lint
npm run build
npm test
npm run test:browser
```

`npm test` covers body limits, validation, mock email delivery, routes, redirects,
and response headers. `npm run test:browser` uses an installed Chrome or Chromium
for navigation, the Returned Book dialog, audio state, and responsive footer
clearance. Set `CHROME_PATH` to the browser executable if it is installed in a
nonstandard location. The tests start their own loopback server and email fixture
and shut them down afterward.

When changing navigation, forms, or audio, run both suites on a fresh build.
Review the room on a physical phone when playback or visual presentation changes.
Any future CI workflow should use the same commands and a locally installed
Chromium, with the loopback fixture and no deployment or email credentials.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
