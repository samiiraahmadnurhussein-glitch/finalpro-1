// 1. Farriin fudud oo console-ka lagu daabaco
console.log("-----------------------------------------");
console.log("Ku soo dhowaad Barashada Node.js!");
console.log("-----------------------------------------");

// 2. Isku dar xisaabeed
const tiro1 = 15;
const tiro2 = 25;
const natiijo = tiro1 + tiro2;

console.log(`Xisaab: ${tiro1} + ${tiro2} = ${natiijo}`);

// 3. Shaqo (Function) yar oo magaca salaanta
function salaama(magac) {
    return `Haye ${magac}, ku soo dhowaad dunida programming-ka!`;
}

console.log(salaama("Arday"));

// 4. Hubinta nidaamka (OS information)
const os = require('os');
console.log("Nidaamkaaga (OS):", os.platform());
console.log("Xusuusta xorta ah (Free Memory):", (os.freemem() / 1024 / 1024 / 1024).toFixed(2), "GB");

console.log("-----------------------------------------");
console.log("Si aad u maamusho faylkan, qor: node hello.js");
