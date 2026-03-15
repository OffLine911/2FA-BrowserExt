/**
 * Known service icons/colors for popular 2FA providers.
 */

const ServiceIcons = (() => {
  const services = {
    google:       { color: '#4285f4', icon: 'G' },
    gmail:        { color: '#ea4335', icon: '✉' },
    github:       { color: '#8b5cf6', icon: '⌥' },
    gitlab:       { color: '#fc6d26', icon: '◆' },
    microsoft:    { color: '#00a4ef', icon: 'M' },
    apple:        { color: '#555555', icon: '' },
    amazon:       { color: '#ff9900', icon: 'A' },
    aws:          { color: '#ff9900', icon: '▲' },
    facebook:     { color: '#1877f2', icon: 'f' },
    meta:         { color: '#1877f2', icon: 'M' },
    twitter:      { color: '#1da1f2', icon: '𝕏' },
    x:            { color: '#000000', icon: '𝕏' },
    discord:      { color: '#5865f2', icon: 'D' },
    slack:        { color: '#4a154b', icon: 'S' },
    dropbox:      { color: '#0061ff', icon: 'D' },
    steam:        { color: '#1b2838', icon: 'S' },
    reddit:       { color: '#ff4500', icon: 'R' },
    twitch:       { color: '#9146ff', icon: 'T' },
    linkedin:     { color: '#0a66c2', icon: 'in' },
    paypal:       { color: '#003087', icon: 'P' },
    stripe:       { color: '#635bff', icon: 'S' },
    shopify:      { color: '#96bf48', icon: '🛒' },
    cloudflare:   { color: '#f38020', icon: 'CF' },
    digitalocean: { color: '#0080ff', icon: 'DO' },
    heroku:       { color: '#430098', icon: 'H' },
    npm:          { color: '#cb3837', icon: 'N' },
    docker:       { color: '#2496ed', icon: '🐳' },
    bitbucket:    { color: '#0052cc', icon: 'B' },
    figma:        { color: '#f24e1e', icon: 'F' },
    notion:       { color: '#000000', icon: 'N' },
    protonmail:   { color: '#6d4aff', icon: 'P' },
    proton:       { color: '#6d4aff', icon: 'P' },
    binance:      { color: '#f0b90b', icon: 'B' },
    coinbase:     { color: '#0052ff', icon: 'C' },
    kraken:       { color: '#5741d9', icon: 'K' },
    epic:         { color: '#2f2d2e', icon: 'E' },
    ubisoft:      { color: '#0070ff', icon: 'U' },
    ea:           { color: '#000000', icon: 'EA' },
    snapchat:     { color: '#fffc00', icon: 'S' },
    tiktok:       { color: '#000000', icon: 'T' },
    instagram:    { color: '#e4405f', icon: 'I' },
    zoom:         { color: '#2d8cff', icon: 'Z' },
    bitwarden:    { color: '#175ddc', icon: 'B' },
    lastpass:     { color: '#d32d27', icon: 'L' },
    '1password':  { color: '#0572ec', icon: '1P' },
    netlify:      { color: '#00c7b7', icon: 'N' },
    vercel:       { color: '#000000', icon: '▲' },
    namecheap:    { color: '#de3723', icon: 'N' },
    godaddy:      { color: '#1bdbdb', icon: 'GD' },
    wordpress:    { color: '#21759b', icon: 'W' },
    ovh:          { color: '#123f6d', icon: 'O' },
    oracle:       { color: '#f80000', icon: 'O' },
    samsung:      { color: '#1428a0', icon: 'S' },
    nvidia:       { color: '#76b900', icon: 'N' },
    adobe:        { color: '#ff0000', icon: 'A' },
    atlassian:    { color: '#0052cc', icon: 'A' },
    jira:         { color: '#0052cc', icon: 'J' },
  };

  function get(issuer) {
    const key = issuer.toLowerCase().replace(/[^a-z0-9]/g, '');
    for (const [name, data] of Object.entries(services)) {
      if (key.includes(name)) return data;
    }
    return null;
  }

  return { get };
})();
