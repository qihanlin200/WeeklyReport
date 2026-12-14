// Only heading prefixes: never apply to body lists or technical names.
export function headingText(text){
 return String(text).replace(/^\s*(?:(?:[\d０-９]+\s*[、)）]\s*|[\d０-９]+\s*[．.](?:\s+(?=\S)|(?=[\u3400-\u9fff]))|第\s*(?:[\d０-９]+|[一二三四五六七八九十百]+)\s*(?:章|节|篇|部分)\s*|[一二三四五六七八九十百]+[、．.]\s*|[（(](?:\d+|[一二三四五六七八九十百]+)[）)]\s*|[①-⑳❶-❿]\s*|[0-9]\uFE0F?\u20E3\s*|[🔹🔸🔷🔶📌📍⭐★☆●○◆◇▪▫▶▷✅]\uFE0F?\s*))+/, '').trim();
}
