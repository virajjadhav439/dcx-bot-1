
const { generateSignature } = require("./signer");

// Dummy test data - never use your actual API secret here
const payload = JSON.stringify({
    timestamp: 123456789
});

const signature = generateSignature(
    payload,
    "dummy-test-secret"
);

console.log("Generated Signature:", signature);
console.log("Signature Length:", signature.length);

console.log(
    "Valid SHA256 Hex:",
    /^[a-f0-9]{64}$/.test(signature)
);
