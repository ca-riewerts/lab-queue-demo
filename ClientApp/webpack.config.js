const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const { CleanWebpackPlugin } = require('clean-webpack-plugin');

// Determine public path:
//  - In development we want '/'
//  - In production (publish to IIS virtual/app under /LabQ) we want '/LabQ/'
//  - Allow override via environment variable PUBLIC_PATH for flexibility.
const isProd = process.env.NODE_ENV === 'production';
const publicPath = process.env.PUBLIC_PATH || (isProd ? '/LabQ/' : '/');

module.exports = {
  entry: './src/index.tsx',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: '[name].[contenthash].js',
    publicPath
  },
  resolve: {
    extensions: ['.tsx', '.ts', '.js', '.jsx']
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        use: 'ts-loader',
        exclude: /node_modules/,
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader']
      }
    ]
  },
  plugins: [
    new CleanWebpackPlugin(),
    new HtmlWebpackPlugin({
      template: './public/index.html',
      filename: 'index.html'
    })
  ],
  devServer: {
    static: {
      directory: path.join(__dirname, 'dist')
    },
    port: 3000,
    open: true,
    historyApiFallback: true,
    proxy: [
      {
        context: ['/api'],
        target: 'http://localhost:5245',
        changeOrigin: true,
        logLevel: 'debug'
      },
      {
        context: ['/queueHub'],
        target: 'http://localhost:5245',
        ws: true,
        changeOrigin: true,
        logLevel: 'debug'
      }
    ]
  },
  mode: isProd ? 'production' : 'development',
  devtool: isProd ? 'source-map' : 'cheap-module-source-map'
};