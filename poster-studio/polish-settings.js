export const minPolishMinutes=1;
export const maxPolishMinutes=30;

export const defaultPolishMinutes=scope=>scope==='report'?10:5;

export function validPolishMinutes(value){
 return Number.isInteger(value)&&value>=minPolishMinutes&&value<=maxPolishMinutes;
}
