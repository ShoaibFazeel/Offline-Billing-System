const path = require("path")

module.exports = {
  mode: process.env.NODE_ENV === "development" ? "development" : "production",
  entry: "./src/index.js",
  output: {
    path: path.resolve(__dirname, "build"),
    filename: "index.js",
  },
  module: {
    rules: [
      {
        test: /\.(js|jsx)$/,
        exclude: /node_modules/,
        use: {
          loader: "babel-loader",
          options: {
            presets: ["@babel/preset-env", ["@babel/preset-react", { runtime: "automatic" }]],
          },
        },
      },
      {
        test: /\.css$/,
        use: ["style-loader", "css-loader", "postcss-loader"],
      },
      {
        // Inside index.js, so that nothing has to be loaded from a file or the internet
        test: /\.(woff2|svg)$/,
        type: "asset/inline",
      },
    ],
  },
  resolve: {
    extensions: [".js", ".jsx"],
  },
  target: "electron-renderer",
  devtool: "source-map",
}
