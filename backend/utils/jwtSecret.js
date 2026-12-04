module.exports = function jwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (typeof secret !== "string" || Buffer.byteLength(secret) < 32) throw new Error("JWT_SECRET must contain at least 32 bytes");
  return secret;
};
