// Words that get masked with asterisks in chat and IMs. Matched as whole words,
// case-insensitively. Edit freely; keep it short and obvious — a long clever list
// just invites creative spelling. Slurs belong here; mild swearing is a judgment call.
export const BAD_WORDS = [
  'fuck', 'fucking', 'fucker', 'motherfucker',
  'shit', 'bullshit',
  'bitch', 'asshole', 'cunt', 'dick', 'pussy',
  'nigger', 'nigga', 'faggot', 'fag', 'retard', 'retarded', 'kike', 'spic', 'chink', 'tranny',
];

const pattern = new RegExp(`\\b(${BAD_WORDS.join('|')})\\b`, 'gi');

/** Replace bad words with asterisks, keeping the first letter: "shit" -> "s***". */
export function maskBadWords(text) {
  return text.replace(pattern, (word) => word[0] + '*'.repeat(word.length - 1));
}

const anywhere = new RegExp(BAD_WORDS.join('|'), 'i');

/** Stricter check for screen names and room names: a bad word hiding inside another word still counts. */
export function containsBadWord(text) {
  return anywhere.test(text);
}
