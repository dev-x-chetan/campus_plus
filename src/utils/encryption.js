import CryptoJS from 'crypto-js';

// NOTE: Symmetric obfuscation key derived from sorted conversation participant IDs.
// Kept deterministic for backwards compatibility with existing messages in MongoDB.
// This hides plaintext at rest from casual DB inspection, NOT true zero-knowledge E2EE.
const generateConversationKey = (userId1, userId2) => {
  const sortedIds = [String(userId1), String(userId2)].sort();
  return `CP_SECRET_${sortedIds[0]}_${sortedIds[1]}`;
};

export const encryptMessage = (text, senderId, receiverId) => {
  if (!text) return text;
  try {
    const secretKey = generateConversationKey(senderId, receiverId);
    return CryptoJS.AES.encrypt(text, secretKey).toString();
  } catch (error) {
    console.error("Encryption error:", error);
    return text; // Fallback to raw text if encryption fails
  }
};

export const decryptMessage = (encryptedText, senderId, receiverId) => {
  if (!encryptedText) return encryptedText;
  
  // If the text doesn't look like an encrypted string (e.g., legacy messages), return it directly
  if (!encryptedText.startsWith('U2FsdGVkX1')) {
    return encryptedText;
  }

  try {
    const secretKey = generateConversationKey(senderId, receiverId);
    const bytes = CryptoJS.AES.decrypt(encryptedText, secretKey);
    const originalText = bytes.toString(CryptoJS.enc.Utf8);
    
    // If decryption fails (e.g. wrong key or malformed), it returns empty string
    return originalText || encryptedText;
  } catch (error) {
    // If decryption throws an error, return the original text
    return encryptedText;
  }
};
