const fs = require('fs');
const path = require('path');

// Magaca faylka aan abuureyno
const filepath = path.join(__dirname, 'kayd.txt');

console.log("-----------------------------------------");
console.log("Casharka: Kaydinta Xogta (File Handling)");
console.log("-----------------------------------------");

// 1. Qoraal cusub oo aan galinayno faylka (Write)
const qoraal = "Kani waa xogtii ugu horreysay ee aan ku keydiyo Node.js!\nWaqtiga: " + new Date().toLocaleString() + "\n";

fs.writeFile(filepath, qoraal, (err) => {
    if (err) {
        console.error("Khalad ayaa dhacay markii la qorayay faylka:", err);
        return;
    }
    console.log("✅ 1. Faylkii waa la abuuray, qoraalkiina waa lagu guuleystay.");

    // 2. Qoraal kale ku dar (Append)
    const qoraalDheeraad = "Node.js waa mid aad u xoog badan! 🔥\n";
    fs.appendFile(filepath, qoraalDheeraad, (err) => {
        if (err) {
            console.error("Khalad ayaa dhacay markii xogta lagu darayay:", err);
            return;
        }
        console.log("✅ 2. Xog hor leh ayaa lagu daray faylka.");

        // 3. Akhri faylka (Read)
        fs.readFile(filepath, 'utf8', (err, data) => {
            if (err) {
                console.error("Khalad ayaa dhacay markii la akhrinayay:", err);
                return;
            }
            console.log("-----------------------------------------");
            console.log("📖 Natiijada faylka dhexdiisa ah:");
            console.log(data);
            console.log("-----------------------------------------");
        });
    });
});
