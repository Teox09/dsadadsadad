const config = require('./config.json');
const { 
    Client, 
    GatewayIntentBits, 
    EmbedBuilder, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle, 
    PermissionsBitField,
    AttachmentBuilder 
} = require('discord.js');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
    ]
});

// ✅ BOT HAZIR OLDUĞUNDA
client.on('ready', () => {
    console.log(`🔥 ${client.user.tag} Ticket Sistemi Hazır!`);
    client.user.setActivity('', { type: 3 });
});

// 📩 KURULUM KOMUTU: !ticket-kur
client.on('messageCreate', async (message) => {
    if (message.author.bot || !message.guild) return;

    if (message.content === `${config.prefix}ticket-kur`) {
        // Sadece yöneticiler kullanabilsin
        if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator)) return;

        const embed = new EmbedBuilder()
            .setTitle('🆘 Discord Core Destek Merkezi')
            .setDescription(`
            Merhaba! Yardıma mı ihtiyacınız var?
            
            Bot altyapıları, kod hataları veya sunucu sorunları için destek ekibimiz burada.
            
            📩 **Destek Talebi Oluşturmak İçin:**
            Aşağıdaki butona tıklayın ve sizin için açılan özel kanala gidin.
            `)
            .setColor('#00ff00') // Yeşil renk
            .setFooter({ text: 'CoreGuard Support System' });

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('ticket_olustur')
                .setLabel('Destek Talebi Oluştur')
                .setEmoji('📩')
                .setStyle(ButtonStyle.Success)
        );

        await message.channel.send({ embeds: [embed], components: [row] });
        await message.delete(); // Komut mesajını sil
    }
});

// 🖱️ BUTON ETKİLEŞİMLERİ (AÇMA / KAPATMA / LOGLAMA)
client.on('interactionCreate', async (interaction) => {
    if (!interaction.isButton()) return;

    // --- 1. TICKET OLUŞTURMA ---
    if (interaction.customId === 'ticket_olustur') {
        await interaction.deferReply({ ephemeral: true });

        // Kullanıcının zaten açık bir ticketi var mı? (Topic kısmından kontrol ediyoruz)
        const mevcutTicket = interaction.guild.channels.cache.find(c => c.topic === interaction.user.id);
        if (mevcutTicket) {
            return interaction.editReply(`❌ Zaten açık bir destek talebiniz var: <#${mevcutTicket.id}>`);
        }

        try {
            // Kanalı oluştur
            const kanal = await interaction.guild.channels.create({
                name: `ticket-${interaction.user.username}`,
                type: 0, // Yazı kanalı
                parent: config.ticketAyarlari.ticketKategorisi,
                topic: interaction.user.id, // Kullanıcı ID'sini buraya gizliyoruz
                permissionOverwrites: [
                    { 
                        id: interaction.guild.id, // @everyone
                        deny: [PermissionsBitField.Flags.ViewChannel] // Göremesin
                    },
                    { 
                        id: interaction.user.id, // Ticket Sahibi
                        allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] // Görsün ve Yazsın
                    },
                    { 
                        id: config.ticketAyarlari.yetkiliRolID, // Yetkili Rolü
                        allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] // Görsün ve Yazsın
                    },
                ]
            });

            // Kanalın içine hoş geldin mesajı at
            const welcomeEmbed = new EmbedBuilder()
                .setTitle(`👋 Hoş Geldin, ${interaction.user.username}!`)
                .setDescription('Yetkili ekibimiz en kısa sürede sizinle ilgilenecektir.\nLütfen sorununuzu görsellerle destekleyerek anlatın.')
                .setColor('#0099ff');

            const kapaButon = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('ticket_kapat_istek')
                    .setLabel('Talebi Kapat')
                    .setEmoji('🔒')
                    .setStyle(ButtonStyle.Secondary)
            );

            await kanal.send({ 
                content: `<@${interaction.user.id}> | <@&${config.ticketAyarlari.yetkiliRolID}>`, 
                embeds: [welcomeEmbed], 
                components: [kapaButon] 
            });

            await interaction.editReply(`✅ Destek kanalınız oluşturuldu: ${kanal}`);

        } catch (error) {
            console.error(error);
            await interaction.editReply("❌ Hata: Kategori ID'sini veya Bot Yetkilerini kontrol edin.");
        }
    }

    // --- 2. KAPATMA İSTEĞİ (ONAY KUTUSU) ---
    if (interaction.customId === 'ticket_kapat_istek') {
        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('ticket_sil_onay').setLabel('Evet, Kapat').setStyle(ButtonStyle.Danger),
            new ButtonBuilder().setCustomId('ticket_sil_iptal').setLabel('Vazgeç').setStyle(ButtonStyle.Secondary)
        );
        await interaction.reply({ content: "Bu destek talebini kapatmak istediğinize emin misiniz? **Sohbet geçmişi kaydedilecektir.**", components: [row] });
    }

    // --- 3. İPTAL ---
    if (interaction.customId === 'ticket_sil_iptal') {
        await interaction.message.delete(); // Onay mesajını siler
    }

    // --- 4. ONAYLANDI: LOG AL VE SİL ---
    if (interaction.customId === 'ticket_sil_onay') {
        const channel = interaction.channel;
        
        await interaction.reply("🖨️ Sohbet geçmişi kaydediliyor ve kanal siliniyor...");

        try {
            // Son 100 mesajı çek
            const messages = await channel.messages.fetch({ limit: 100 });
            
            // Mesajları okunabilir formata çevir
            const logIcerigi = messages.reverse().map(m => {
                const zaman = new Date(m.createdTimestamp).toLocaleString('tr-TR');
                return `[${zaman}] ${m.author.tag}: ${m.content} ${m.attachments.size > 0 ? '(Dosya/Resim)' : ''}`;
            }).join('\n');

            // Dosya oluştur (Buffer)
            const logDosyasi = new AttachmentBuilder(Buffer.from(logIcerigi, 'utf-8'), { name: `ticket-log-${channel.name}.txt` });

            // Log kanalına gönder
            const logKanali = interaction.guild.channels.cache.get(config.ticketAyarlari.logKanalID);
            
            if (logKanali) {
                const logEmbed = new EmbedBuilder()
                    .setTitle('Ticket Kapatıldı')
                    .addFields(
                        { name: 'Kapatan', value: interaction.user.tag, inline: true },
                        { name: 'Kanal Sahibi', value: `<@${channel.topic}>`, inline: true },
                        { name: 'Mesaj Sayısı', value: `${messages.size}`, inline: true }
                    )
                    .setColor('Red')
                    .setTimestamp();

                await logKanali.send({ embeds: [logEmbed], files: [logDosyasi] });
            }
        } catch (err) {
            console.log("Loglama hatası:", err);
        }

        // Kanalı sil (3 saniye bekle)
        setTimeout(() => {
            channel.delete().catch(() => {});
        }, 3000);
    }
});

client.login(config.token);