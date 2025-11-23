// dotenv satırını sildik, yerine config dosyasını çağırıyoruz
const config = require('./config.json');

const { 
    Client, 
    GatewayIntentBits, 
    EmbedBuilder, 
    ActionRowBuilder, 
    StringSelectMenuBuilder, 
    StringSelectMenuOptionBuilder,
    PermissionsBitField 
} = require('discord.js');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
    ]
});

client.on('ready', () => {
    console.log(`🔥 ${client.user.tag} devrede! Config.json kullanılıyor.`);
    client.user.setActivity('', { type: 3 });
});

// 🛠️ KURULUM KOMUTU: !rol-kur
client.on('messageCreate', async (message) => {
    // Prefixi config dosyasından çekiyoruz
    if (message.content === `${config.prefix}rol-kur`) {
        
        // Yetki Kontrolü
        if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
            return message.reply("❌ Bu komut için Yönetici yetkisi lazım.");
        }

        const statusMsg = await message.channel.send("⚙️ Config dosyasındaki roller taranıyor...");
        const guild = message.guild;

        // 1. ADIM: Rolleri Config dosyasından okuyup Kontrol Et / Oluştur
        // config.roles diyerek JSON'daki listeye ulaşıyoruz
        for (const ayar of config.roles) {
            let role = guild.roles.cache.find(r => r.name === ayar.label);

            if (!role) {
                try {
                    await guild.roles.create({
                        name: ayar.label,
                        color: ayar.color,
                        reason: 'Discord Core Otomatik Rol Sistemi',
                    });
                    console.log(`✅ [OLUŞTURULDU] ${ayar.label}`);
                } catch (e) {
                    console.error(`❌ [HATA] ${ayar.label} rolü oluşturulamadı.`);
                }
            } else {
                console.log(`ℹ️ [MEVCUT] ${ayar.label} zaten var.`);
            }
        }

        // 2. ADIM: Menü (Dropdown) Oluştur
        const selectMenu = new StringSelectMenuBuilder()
            .setCustomId('dil_secim_menusu')
            .setPlaceholder('Yazılım dillerini seçmek için tıkla...')
            .setMinValues(0)
            .setMaxValues(config.roles.length); // Maksimum seçim sayısı rol sayısı kadar

        // Seçenekleri menüye ekle
        config.roles.forEach(ayar => {
            selectMenu.addOptions(
                new StringSelectMenuOptionBuilder()
                    .setLabel(ayar.label)
                    .setValue(ayar.value)
                    .setDescription(ayar.description)
                    .setEmoji(ayar.emoji)
            );
        });

        const row = new ActionRowBuilder().addComponents(selectMenu);

        const embed = new EmbedBuilder()
            .setTitle('🧬 Discord Core - Geliştirici Rolleri')
            .setDescription(`Aşağıdaki menüyü kullanarak ilgilendiğin dilleri seçebilirsin.\n\n✨ **Nasıl Çalışır?**\n• Menüden dilleri seç.\n• Seçimi kaldırırsan rolün otomatik silinir.`)
            .setColor('#2F3136')
            .setFooter({ text: 'Discord Core Altyapı Sistemi' });

        await message.channel.send({ embeds: [embed], components: [row] });
        await statusMsg.delete();
        await message.delete();
    }
});

// 🖱️ MENÜ ETKİLEŞİMİ
client.on('interactionCreate', async (interaction) => {
    if (!interaction.isStringSelectMenu()) return;

    if (interaction.customId === 'dil_secim_menusu') {
        await interaction.deferReply({ ephemeral: true });

        const secilenDegerler = interaction.values;
        const member = interaction.member;
        const guild = interaction.guild;

        const eklenenler = [];
        const cikarilanlar = [];

        // Config.roles üzerinden dönüyoruz
        for (const ayar of config.roles) {
            const role = guild.roles.cache.find(r => r.name === ayar.label);
            if (!role) continue;

            if (secilenDegerler.includes(ayar.value)) {
                if (!member.roles.cache.has(role.id)) {
                    await member.roles.add(role);
                    eklenenler.push(role.name);
                }
            } else {
                if (member.roles.cache.has(role.id)) {
                    await member.roles.remove(role);
                    cikarilanlar.push(role.name);
                }
            }
        }

        let sonucMesaji = "";
        if (eklenenler.length > 0) sonucMesaji += `✅ **Eklenenler:** ${eklenenler.join(', ')}\n`;
        if (cikarilanlar.length > 0) sonucMesaji += `🗑️ **Çıkarılanlar:** ${cikarilanlar.join(', ')}\n`;
        if (eklenenler.length === 0 && cikarilanlar.length === 0) sonucMesaji = "ℹ️ Herhangi bir değişiklik yapmadın.";

        await interaction.editReply({ content: sonucMesaji });
    }
});

// Botu config dosyasındaki token ile başlatıyoruz
client.login(config.token);