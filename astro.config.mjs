// @ts-check
import { defineConfig, envField } from 'astro/config';
import wix from "@wix/astro";
import wixPages from "@wix/astro-pages";

import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import wixHostingAdapter from "@wix/astro-wix-hosting-adapter";

// https://astro.build/config
export default defineConfig({
  env: {
    schema: {
      POSTHOG_PROJECT_TOKEN: envField.string({ context: "server", access: "secret", optional: true }),
      POSTHOG_HOST: envField.string({
        context: "server",
        access: "public",
        optional: true,
        default: "https://us.i.posthog.com",
      }),
    },
  },
  integrations: [wix(), wixPages(), react()],
  security: { checkOrigin: false },
  adapter: wixHostingAdapter(),

  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "lucide-react",
        "three",
        "three/examples/jsm/libs/meshopt_decoder.module.js",
        "@react-three/fiber",
        "@react-three/drei",
      ],
    },
  },

  image: {
    domains: ["static.wixstatic.com"],
  },

  output: "server",
});