-- Store refresh-token verifiers instead of bearer tokens. SHA2() matches
-- lib/jwt.ts hashRefreshToken() (SHA-256, lowercase hexadecimal output).
UPDATE `refresh_tokens`
SET `token` = SHA2(`token`, 256)
WHERE `token` NOT REGEXP '^[0-9a-f]{64}$';
