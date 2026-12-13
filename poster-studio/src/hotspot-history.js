export function mergeHistory(current,incoming){
 const merge=(old,rows,key)=>{const map=new Map(old.map(r=>[r[key],r]));for(const row of rows||[])map.set(row[key],row);return [...map.values()]};
 return {searches:merge(current.searches,incoming?.searches,'id'),generations:merge(current.generations,incoming?.generations,'batchId')};
}
