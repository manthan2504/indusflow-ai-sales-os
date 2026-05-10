const config = {
  content: [
    "./src/pages/**/*.{js,jsx,mdx}",
    "./src/components/**/*.{js,jsx,mdx}",
    "./src/app/**/*.{js,jsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        surface: "#0B1220",
        border: "#1E293B"
      }
    }
  },
  plugins: []
};

export default config;
