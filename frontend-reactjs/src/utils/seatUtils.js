export const numberToRowLetter = (number) => {
    if (number < 1 || number > 26) return "?";
    return String.fromCharCode(65 + number - 1);
};