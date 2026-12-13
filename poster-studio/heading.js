// Only heading prefixes: never apply to body lists or technical names.
export function headingText(text){
 return String(text).replace(/^\s*(?:(?:\d+\s*[、．.]\s+(?=\S)|\d+\s*[、．]\s*|[一二三四五六七八九十百]+[、．.]\s*|[（(](?:\d+|[一二三四五六七八九十百]+)[）)]\s*|[①-⑳❶-❿]\s*|[0-9]\uFE0F?\u20E3\s*|[🔹🔸🔷🔶📌📍⭐★☆●○◆◇▪▫▶▷✅]\uFE0F?\s*))+/, '').trim();
}
