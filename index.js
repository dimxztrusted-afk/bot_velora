const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const P = require('pino');
const qrcode = require('qrcode-terminal');

// Bot otomatis nurut ke Admin Grup
let isOffline = false;
let offlineTimer = null;
const groupSettings = {}; 
const userWarnings = {};  

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info');
    
    const sock = makeWASocket({
        auth: state,
        logger: P({ level: 'silent' }),
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('messages.upsert', async (m) => {
        try {
            const msg = m.messages[0];
            if (!msg.message) return;

            const sender = msg.key.remoteJid;
            const isGroup = sender.endsWith('@g.us');
            const text = msg.message.conversation || 
                         msg.message.extendedTextMessage?.text || 
                         msg.message.imageMessage?.caption || '';
            
            const senderJid = msg.key.participant || msg.key.remoteJid;
            const pushName = msg.pushName || 'User';
            const isMe = msg.key.fromMe;

            console.log(`[${isGroup ? 'GRUP' : 'PRIBADI'}] ${pushName}: ${text}`); 

            // 1. BOT PRIBADI (MODE OFFLINE)
            if (!isGroup) {
                if (isMe && text.toLowerCase() === 'mati') {
                    isOffline = true;
                    await sock.sendMessage(sender, { text: 'mati' });
                    if (offlineTimer) clearTimeout(offlineTimer);
                    offlineTimer = setTimeout(() => {
                        isOffline = false;
                        sock.sendMessage(sender, { text: 'dimz sudah online kembali!' });
                    }, 5 * 60 * 1000); 
                    return;
                }

                if (isOffline && !isMe) {
                    let reply = "dimz sedang off, mohon tunggu sebentar";
                    if (text.toLowerCase().includes('dimana')) reply = "mohon tunggu sebentar nanti dimz akan membalas pesan anda";
                    if (text.toLowerCase().includes('ko bisa') || text.toLowerCase().includes('kok bisa')) reply = "sabar ya dimz nya sedang off mohon tunggu sampai online";
                    setTimeout(async () => { await sock.sendMessage(sender, { text: reply }); }, 4000);
                    return; 
                }
            }

            // 2. PENJAGA GRUP
            if (isGroup) {
                if (!groupSettings[sender]) {
                    groupSettings[sender] = { 
                        antiLink: false, antiPromosi: false, antiVirtex: false, anti18: false, antiTagall: false,
                        welcome: false, goodbye: false, antiBand: false
                    };
                }
                const set = groupSettings[sender];

                const groupMetadata = await sock.groupMetadata(sender);
                const participant = groupMetadata.participants.find(p => p.id === senderJid);
                const isAdmin = participant ? participant.admin : null;

                if (isAdmin) {
                    const cmd = text.toLowerCase();
                    const mentioned = msg.message.extendedTextMessage?.contextInfo?.mentionedJid || [];
                    
                    if (cmd === '.anti_link') { set.antiLink = true; await sock.sendMessage(sender, { text: `✅ Anti-Link: *AKTIF*` }); return; }
                    else if (cmd === '.stop_anti_link') { set.antiLink = false; await sock.sendMessage(sender, { text: `❌ Anti-Link: *MATI*` }); return; }
                    else if (cmd === '.anti_promosi') { set.antiPromosi = true; await sock.sendMessage(sender, { text: `✅ Anti-Promosi: *AKTIF*` }); return; }
                    else if (cmd === '.stop_anti_promosi') { set.antiPromosi = false; await sock.sendMessage(sender, { text: `❌ Anti-Promosi: *MATI*` }); return; }
                    else if (cmd === '.anti_virteks' || cmd === '.anti_virtex') { set.antiVirtex = true; await sock.sendMessage(sender, { text: `✅ Anti-Virteks: *AKTIF*` }); return; }
                    else if (cmd === '.stop_anti_virteks' || cmd === '.stop_anti_virtex') { set.antiVirtex = false; await sock.sendMessage(sender, { text: `❌ Anti-Virteks: *MATI*` }); return; }
                    else if (cmd === '.anti_18+' || cmd === '.anti_18') { set.anti18 = true; await sock.sendMessage(sender, { text: `✅ Anti-18+: *AKTIF*` }); return; }
                    else if (cmd === '.stop_anti_18+' || cmd === '.stop_anti_18') { set.anti18 = false; await sock.sendMessage(sender, { text: `❌ Anti-18+: *MATI*` }); return; }
                    else if (cmd === '.anti_tagall') { set.antiTagall = true; await sock.sendMessage(sender, { text: `✅ Anti-Tagall: *AKTIF*` }); return; }
                    else if (cmd === '.stop_anti_tagall') { set.antiTagall = false; await sock.sendMessage(sender, { text: `❌ Anti-Tagall: *MATI*` }); return; }
                    else if (cmd === '/set_welcome') { set.welcome = true; await sock.sendMessage(sender, { text: `✅ Welcome: *AKTIF*` }); return; }
                    else if (cmd === '/stop_welcome') { set.welcome = false; await sock.sendMessage(sender, { text: `❌ Welcome: *MATI*` }); return; }
                    else if (cmd === '/set_perpisahan') { set.goodbye = true; await sock.sendMessage(sender, { text: `✅ Perpisahan: *AKTIF*` }); return; }
                    else if (cmd === '/stop_perpisahan') { set.goodbye = false; await sock.sendMessage(sender, { text: `❌ Perpisahan: *MATI*` }); return; }
                    else if (cmd === '.anti_band') { set.antiBand = true; await sock.sendMessage(sender, { text: `🛡️ Anti-Band: *AKTIF*` }); return; }
                    else if (cmd === '.stop_anti_band') { set.antiBand = false; await sock.sendMessage(sender, { text: `❌ Anti-Band: *MATI*` }); return; }

                    else if (cmd.startsWith('.acc') || cmd.startsWith('.tolak') || cmd.startsWith('.kick')) {
                        if (mentioned.length === 0) return sock.sendMessage(sender, { text: '❌ Tag orangnya! Contoh: .kick @nama' });
                        const target = mentioned[0];
                        const tagUser = `@${target.split('@')[0]}`;

                        if (cmd.startsWith('.acc')) {
                            const fotoWelcome = 'https://files.catbox.moe/exxemn.jpg'; 
                            const welcomeText = `*•.¸♡ WELCOME TO VELORA ♡¸.•*\n\nHalo Kak ${tagUser}! 👋\nSelamat datang di VELORA 🤍\n\nJangan lupa intro dulu biar saling kenal ✨\n\nSalam hangat,\nVELORA`;
                            await sock.sendMessage(sender, { image: { url: fotoWelcome }, caption: welcomeText, mentions: [target] });
                        } else {
                            await sock.sendMessage(sender, { text: `🚫 Admin menolak/mengeluarkan ${tagUser} dari grup.`, mentions: [target] });
                            await new Promise(r => setTimeout(r, 1000));
                            await sock.groupParticipantsUpdate(sender, [target], "remove");
                        }
                        return;
                    }
                }

                const linkRegex = /(https?:\/\/[^\s]+)/g;
                const promosiWords = ['jual', 'murah', 'order', 'wa.me', 'promo', 'beli'];
                const virtexWords = ['virtex', 'vcs', 'open bo'];
                const toxic18Words = ['anjing', 'bangsat', 'kontol', 'memek', 'bokep', '18+', 'tai', 'babi'];
                const isMedia = msg.message.imageMessage || msg.message.videoMessage || msg.message.stickerMessage;
                
                const mentions = msg.message.extendedTextMessage?.contextInfo?.mentionedJid || [];
                const isTagAll = mentions.length > 5; 

                let isViolation = false;
                let alasan = "";
                let isOnlyTagAll = false;

                if (set.antiLink && linkRegex.test(text)) { isViolation = true; alasan = "mengirim link"; }
                else if (set.antiPromosi && promosiWords.some(w => text.toLowerCase().includes(w))) { isViolation = true; alasan = "promosi"; }
                else if (set.antiVirtex && virtexWords.some(w => text.toLowerCase().includes(w))) { isViolation = true; alasan = "virtex"; }
                else if (set.anti18 && toxic18Words.some(w => text.toLowerCase().includes(w))) { isViolation = true; alasan = "konten 18+"; }
                else if (set.anti18 && isMedia) { isViolation = true; alasan = "mengirim media 18+"; }
                else if (set.antiTagall && isTagAll) { isViolation = true; alasan = "tag all / mention massal"; isOnlyTagAll = true; }

                if (!isAdmin && isViolation) {
                    await sock.sendMessage(sender, { delete: msg.key });
                    const warnKey = `${sender}_${senderJid}`;
                    if (!userWarnings[warnKey]) userWarnings[warnKey] = 0;
                    userWarnings[warnKey]++;
                    const warnCount = userWarnings[warnKey];
                    const tagUser = `@${senderJid.split('@')[0]}`;

                    if (isOnlyTagAll) {
                        await sock.sendMessage(sender, { text: `⚠️ ${tagUser} jangan tag all kalo bisa tag orang yg kamu perlukan`, mentions: [senderJid] });
                    } else {
                        if (set.antiBand) {
                            await sock.sendMessage(sender, { text: `⚠️ *PERINGATAN KERAS* ⚠️\n${tagUser} dilarang ${alasan}! (Pelanggaran ke-${warnCount})\n\nAdmin akan menindak tegas jika diulangi!`, mentions: [senderJid] });
                        } else {
                            await sock.sendMessage(sender, { text: `${tagUser} terkena hukuman karena ${alasan} (Peringatan ke-${warnCount})`, mentions: [senderJid] });
                        }
                    }
                    return;
                }
            }
        } catch (err) {
            console.log("Error: ", err);
        }
    });

    sock.ev.on('group-participants.update', async (anu) => {
        try {
            const groupId = anu.id;
            const action = anu.action;
            const participants = anu.participants;

            for (let user of participants) {
                const tagUser = `@${user.split('@')[0]}`;

                if (action === 'add') {
                    let isGhost = false;
                    try {
                        const waCheck = await sock.onWhatsApp(user);
                        if (!waCheck || waCheck.length === 0) isGhost = true;
                    } catch (e) {}

                    if (isGhost) {
                        await sock.sendMessage(groupId, { 
                            text: `⚠️ *WARNING* ⚠️\nNomor dengan ${tagUser} *tidak aman* karena mencurigakan ⚠️\n\nBot otomatis mengeluarkan nomor ini dari grup!`, 
                            mentions: [user] 
                        });
                        await new Promise(r => setTimeout(r, 2000));
                        await sock.groupParticipantsUpdate(groupId, [user], "remove");
                    } else {
                        await sock.sendMessage(groupId, { 
                            text: `Woy admin, nomor dengan ${tagUser} *aman* silahkan masukin ke grup`, 
                            mentions: [user] 
                        });
                    }

                } else if (action === 'remove') {
                    if (groupSettings[groupId] && groupSettings[groupId].goodbye) {
                        const fotoGoodbye = 'https://files.catbox.moe/ttes8v.jpg'; 
                        const goodbyeText = `━━━━━━━━━━━━━━━━━━━━━━
    SELAMAT TINGGAL
━━━━━━━━━━━━━━━━━━━━━━

Satu per satu pergi...
Hari ini ${tagUser} meninggalkan VELORA.

Tidak ada kata yang cukup,
hanya terima kasih sudah pernah hadir,
pernah tertawa bersama di sini.

Jaga diri baik-baik ya.
V E L O R A akan merindukanmu 🖤🥀
━━━━━━━━━━━━━━━━━━━━━━`;
                        await sock.sendMessage(groupId, { image: { url: fotoGoodbye }, caption: goodbyeText, mentions: [user] });
                    }
                }
            }
        } catch (err) {
            console.log("Error di Welcome/Goodbye: ", err);
        }
    });

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
            console.log('\n=============================================');
            console.log('SCAN QR CODE INI PAKAI WHATSAPP ANDA:');
            console.log('=============================================\n');
            qrcode.generate(qr, { small: true });
        }

        if (connection === 'open') {
            console.log('\n✅ BOT DIMZ AKTIF & SIAP BEKERJA!\n');
        }

        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            if (shouldReconnect) {
                console.log('Koneksi terputus, mencoba menyambung ulang...');
                startBot();
            }
        }
    });
}

startBot();
