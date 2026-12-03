const express = require('express');
const path = require('path');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const initSqlJs = require('sql.js');
const fs = require('fs');
const { Resend } = require('resend');
const multer = require('multer');
const crypto = require('crypto');
const XLSX = require('xlsx');
require('dotenv').config();

// ==========================================
// KONFIGURASI MULTER & UPLOAD FILE
// ==========================================
const uploadDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, file.fieldname + '-' + uniqueSuffix + ext);
    }
});
const upload = multer({ storage: storage });

// ==========================================
// KONFIGURASI APLIKASI & RESEND
// ==========================================
const app = express();
const PORT = process.env.PORT || 3000;
const resend = new Resend(process.env.RESEND_API_KEY);

let db;
const dbFile = path.join(__dirname, 'triarth.sqlite');

// ==========================================
// INISIALISASI DATABASE SQLITE (SQL.JS)
// ==========================================
initSqlJs().then(SQL => {
    if (fs.existsSync(dbFile)) {
        const filebuffer = fs.readFileSync(dbFile);
        db = new SQL.Database(filebuffer);
        console.log('Database SQLite berhasil dimuat.');
        ensureResetColumns();
        createCmsTables();
        ensureNewsTranslationColumns();
    } else {
        db = new SQL.Database();
        console.log('Membuat database SQLite baru...');
        initDatabase();
        createCmsTables();
        ensureNewsTranslationColumns();
    }
});

function saveDatabase() {
    if (db) {
        const data = db.export();
        fs.writeFileSync(dbFile, Buffer.from(data));
    }
}

// Memastikan kolom reset_token & reset_expires tersedia pada DB eksis
function ensureResetColumns() {
    try {
        db.run(`ALTER TABLE users ADD COLUMN reset_token TEXT`);
    } catch (e) {}
    try {
        db.run(`ALTER TABLE users ADD COLUMN reset_expires DATETIME`);
    } catch (e) {}
}

// Panggil fungsi ini di dalam initSqlJs().then(...) setelah createCmsTables()
function ensureNewsTranslationColumns() {
    try { db.run(`ALTER TABLE news ADD COLUMN title_id TEXT`); } catch (e) {}
    try { db.run(`ALTER TABLE news ADD COLUMN content_id TEXT`); } catch (e) {}
}

// Inisialisasi Tabel Utama & User Admin Default
function initDatabase() {
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT DEFAULT 'editor',
        status TEXT DEFAULT 'active',
        reset_token TEXT,
        reset_expires DATETIME
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS news (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        slug TEXT UNIQUE NOT NULL,
        content TEXT NOT NULL,
        image_url TEXT,
        author_id INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (author_id) REFERENCES users(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        segment TEXT NOT NULL,
        principal TEXT,
        product_name TEXT NOT NULL,
        slug TEXT UNIQUE NOT NULL,
        inci_name TEXT,
        description TEXT,
        function TEXT,
        application TEXT
    )`);

    bcrypt.hash('admin123', 10).then(hashedPass => {
        try {
            db.run(`INSERT INTO users (name, email, password, role, status) VALUES (?, ?, ?, ?, ?)`,
                ['Admin', 'admin@triarth.com', hashedPass, 'admin', 'active']
            );
            saveDatabase();
            console.log('Data admin awal berhasil dimasukkan.');
        } catch (e) {
            console.log('Data awal sudah ada.');
        }
    });
}

// Fungsi Membuat Tabel CMS & Data Default Partner
function createCmsTables() {
    db.run(`CREATE TABLE IF NOT EXISTS site_settings (
        key TEXT PRIMARY KEY,
        value TEXT
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS partners (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        logo_url TEXT NOT NULL,
        website_url TEXT
    )`);

    // TABEL TRANSLATIONS BARU (Non-Hardcode)
    db.run(`CREATE TABLE IF NOT EXISTS translations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        translation_key TEXT UNIQUE NOT NULL,
        en_text TEXT NOT NULL,
        id_text TEXT NOT NULL
    )`);

    const defaultTranslations = [
        ['aboutUs', 'About Us', 'Tentang Kami'],
        ['readMore', 'Read More', 'Baca Selengkapnya'],
['labelPrincipal', 'Principal', 'Prinsipal'],
['labelInci', 'INCI Name', 'Nama INCI'],
['labelDescription', 'Description', 'Deskripsi'],
['labelFunction', 'Function', 'Fungsi'],
['labelApplication', 'Application', 'Aplikasi'],
        ['noLatestNews', 'There is no latest news yet.', 'Belum ada berita terbaru.'],
        ['headOfficeLabel', 'Head Office :', 'Kantor Pusat :'],
        ['backToNews', 'Back to News', 'Kembali ke Berita'],
['byAuthor', 'By', 'Oleh'],
        ['appTitle', 'Application', 'Aplikasi'],
        ['segments', 'Segments', 'Segmen'],
        ['segPersonal', 'Personal Care, Cosmetic & Fragrance', 'Perawatan Pribadi, Kosmetik & Wewangian'],
        ['segPharma', 'Pharmaceutical & Nutraceutical', 'Farmasi & Nutrasetikal'],
        ['segHome', 'Home Care and I&I', 'Perawatan Rumah dan I&I'],
        ['segVet', 'Feedmill & Animal Health', 'Pakan Ternak & Kesehatan Hewan'],
        ['segProcess', 'Processing Chemicals', 'Bahan Kimia Proses'],
        ['news', 'News', 'Berita'],
        ['whoWeAre', 'Who We Are', 'Tentang Kami'],

// --- 1. Personal Care, Cosmetic & Fragrance ---
    ['heroPersonalTitle', 'Personal Care, Cosmetic & Fragrance', 'Perawatan Pribadi, Kosmetik & Wewangian'],
    ['introPersonalParagraph', 'We provide a comprehensive range of high quality ingredients for personal care, cosmetics, and fragrance applications, covering hair care, skin care, color cosmetics, and fragrance formulations. Our portfolio includes rheology modifiers, emulsifiers, emollients, conditioning polymers, active ingredients, pearlescent pigments, preservatives, fragrance ingredients, and more. Backed by our experienced team and technical expertise, we work closely with our partners and customers to develop innovative formulations, enhance product performance, and bring new ideas to life.', 
     'Kami menyediakan rangkaian lengkap bahan berkualitas tinggi untuk aplikasi perawatan pribadi, kosmetik, dan wewangian, mencakup perawatan rambut, perawatan kulit, kosmetik warna, dan formulasi wewangian. Portofolio kami meliputi pengubah rheologi, emulsifier, emolien, polimer kondisioner, bahan aktif, pigmen pearlescent, pengawet, bahan wewangian, dan banyak lagi. Didukung oleh tim berpengalaman dan keahlian teknis, kami bekerja sama erat dengan mitra dan pelanggan untuk mengembangkan formulasi inovatif, meningkatkan performa produk, dan mewujudkan ide-ide baru.'],
    ['appColorCosmetics', 'Color Cosmetics', 'Kosmetik Warna'],
    ['appSkinCare', 'Skin Care', 'Perawatan Kulit'],
    ['appBathShower', 'Bath & Shower', 'Mandi & Mandi Pancuran'],
    ['appHairCare', 'Hair Care', 'Perawatan Rambut'],

    // --- 2. Pharmaceutical & Nutraceutical ---
    ['heroPharmaTitle', 'Pharmaceutical & Nutraceutical', 'Farmasi & Nutraseutikal'],
    ['introPharmaParagraph', 'We offer a comprehensive range of high quality ingredients for pharmaceutical and nutraceutical applications, including Active Pharmaceutical Ingredients (APIs), pharmaceutical excipients, botanical extracts, vitamins, minerals, and other functional ingredients to support the development of pharmaceutical products, dietary supplements, and health focused formulations. With our extensive product portfolio and commitment to quality, we work closely with our partners and customers to provide reliable ingredient solutions that support product innovation, formulation development, and evolving market needs.',
     'Kami menawarkan rangkaian lengkap bahan berkualitas tinggi untuk aplikasi farmasi dan nutraseutikal, termasuk Bahan Aktif Farmasi (API), eksipien farmasi, ekstrak botani, vitamin, mineral, dan bahan fungsional lainnya untuk mendukung pengembangan produk farmasi, suplemen makanan, dan formulasi yang berfokus pada kesehatan. Dengan portofolio produk yang luas dan komitmen terhadap kualitas, kami bekerja sama erat dengan mitra dan pelanggan untuk menyediakan solusi bahan andal yang mendukung inovasi produk, pengembangan formulasi, dan kebutuhan pasar yang terus berkembang.'],
    ['appPharma', 'Pharmaceutical', 'Farmasi'],
    ['appFunctionalFood', 'Functional Food', 'Makanan Fungsional'],
    ['appExcipient', 'Excipient', 'Eksipien'],

    // --- 3. Home Care and I&I ---
    ['heroHomeTitle', 'Home Care and I&I', 'Perawatan Rumah dan I&I'],
    ['introHomeParagraph', 'Supplying various specialty surfactants and performance additives such as hydrotrope, fabric softener, product thickener, emulsifier, dispersant, wetting agent, biocide and preservative to meet consumer needs for optimizing product performance for household cleaning and industrial & institutional applications.',
     'Menyediakan berbagai surfaktan khusus dan aditif performa seperti hidrotrop, pelembut pakaian, pengental produk, emulsifier, dispersan, zat pembasah, biocide, dan pengawet untuk memenuhi kebutuhan konsumen dalam mengoptimalkan performa produk untuk pembersih rumah tangga serta aplikasi industri & institusional.'],
    ['appHomeCare', 'Home Care', 'Perawatan Rumah'],
    ['appInstitutionalCleaning', 'Institutional Cleaning', 'Pembersih Institusional'],
    ['appIndustrialCleaning', 'Industrial Cleaning', 'Pembersih Industri'],

    // --- 4. Feedmill & Animal Health ---
    ['heroFeedmillTitle', 'Feedmill & Animal Health', 'Pakan Ternak & Kesehatan Hewan'],
    ['introFeedmillParagraph', 'We provide a comprehensive range of specialty feed additives and animal health solutions designed to support animal nutrition, health, and performance. Our portfolio includes antioxidants, acidifiers, vitamins and mineral premixes, mycotoxin binders, mold inhibitors, and other functional ingredients for the feedmill, livestock, poultry, and aquaculture industries. Through our commitment to quality and reliable ingredient solutions, we work closely with our partners and customers to address industry challenges, optimize feed quality, support animal health, and improve overall production efficiency.',
     'Kami menyediakan rangkaian lengkap aditif pakan khusus dan solusi kesehatan hewan yang dirancang untuk mendukung nutrisi, kesehatan, dan performa hewan. Portofolio kami meliputi antioksidan, pengasam, premiks vitamin dan mineral, pengikat mikotoksin, penghambat jamur, dan bahan fungsional lainnya untuk industri pakan ternak, peternakan, unggas, and akuakultur. Melalui komitmen kami terhadap kualitas dan solusi bahan yang andal, kami bekerja sama dengan mitra dan pelanggan untuk mengatasi tantangan industri, mengoptimalkan kualitas pakan, mendukung kesehatan hewan, dan meningkatkan efisiensi produksi secara keseluruhan.'],
    ['appAquaculture', 'Aquaculture', 'Akuakultur'],
    ['appLivestockPoultry', 'Livestock & Poultry', 'Ternak & Unggas'],

    // --- 5. Processing Chemicals ---
    ['heroProcessingTitle', 'Processing Chemicals', 'Bahan Kimia Proses'],
    ['introProcessingParagraph', 'We offer a wide range of specialty chemicals designed to optimize industrial processes, enhance product quality, and improve operational efficiency. Our portfolio includes functional chemical solutions tailored to meet the diverse needs of various industries, supporting applications such as process optimization, performance enhancement, and product quality improvement. With our commitment to quality and reliable supply, we work closely with our partners and customers to identify the right solutions for their specific processing needs, helping them achieve consistent results and greater operational efficiency.',
     'Kami menawarkan berbagai bahan kimia khusus yang dirancang untuk mengoptimalkan proses industri, meningkatkan kualitas produk, dan meningkatkan efisiensi operasional. Portofolio kami mencakup solusi kimia fungsional yang disesuaikan untuk memenuhi beragam kebutuhan berbagai industri, mendukung aplikasi seperti optimasi proses, peningkatan performa, and peningkatan kualitas produk. Dengan komitmen kami terhadap kualitas dan pasokan yang andal, kami bekerja sama dengan mitra dan pelanggan untuk mengidentifikasi solusi yang tepat bagi kebutuhan pemrosesan spesifik mereka, membantu mereka mencapai hasil yang konsisten dan efisiensi operasional yang lebih tinggi.'],
    
    // Processing Chemicals Sub-Applications
    ['procMetalworkingTitle', 'Metalworking Fluid', 'Cairan Pengerjaan Logam'],
    ['procMetalworkingDesc', 'Offering specialty chemicals and customized blends to help Metalworking Fluid formulators create final products that are tailored to their specific needs with durable and high-performance solutions. We provide specialty additives for niche application areas in anti-foam, corrosion inhibitor, emulsifier, wetting agent, lubricant, biocide, and preservative.',
     'Menawarkan bahan kimia khusus dan campuran khusus untuk membantu formulator Cairan Pengerjaan Logam menciptakan produk akhir yang disesuaikan dengan kebutuhan spesifik mereka dengan solusi yang tahan lama dan berperformansi tinggi. Kami menyediakan aditif khusus untuk area aplikasi khusus pada anti-busa, inhibitor korosi, emulsifier, zat pembasah, pelumas, biocide, dan pengawet.'],
    
    ['procBatteryTitle', 'Battery', 'Baterai'],
    ['procBatteryDesc', 'Providing specialty additives for niche application areas in the battery manufacturing and processing.',
     'Menyediakan aditif khusus untuk area aplikasi khusus dalam manufaktur dan pemrosesan baterai.'],
    
    ['procTextileTitle', 'Textile Formulator', 'Formulator Tekstil'],
    ['procTextileDesc', 'Offering specialty chemicals for different steps of textile processing preparation, mercerization, bleaching, pre-treatment, finishing, washing off, and after-treatment, which includes specialty surfactants, levelling agents, and various softeners.',
     'Menawarkan bahan kimia khusus untuk berbagai langkah persiapan pemrosesan tekstil, merserisasi, pemutihan, pra-perawatan, penyelesaian akhir, pencucian, dan pasca-perawatan, yang mencakup surfaktan khusus, zat perata, dan berbagai pelembut.'],
    
    ['procWaterTitle', 'Water Treatment', 'Pengolahan Air'],
    ['procWaterDesc', 'Providing additives for high performance solutions in a broad case of applications for Industrial water treatment.',
     'Menyediakan aditif untuk solusi berkinerja tinggi dalam berbagai kasus aplikasi untuk pengolahan air industri.'],
    
    ['procCropTitle', 'Crop Care Formulator', 'Formulator Perawatan Tanaman'],
    ['procCropDesc', 'Specialty surfactants, customized blends, and Ingredients designed for Crop Care to help farmers prevent weeds, fungi, and pests, which destroy their crops.',
     'Surfaktan khusus, campuran khusus, dan bahan yang dirancang untuk Perawatan Tanaman guna membantu petani mencegah gulma, jamur, dan hama yang merusak tanaman mereka.'],

        // Di dalam array defaultTranslations (app.js):
['aboutTitle', 'About Us', 'Tentang Kami'],
['contactTitle', 'Contact Us', 'Hubungi Kami'],
['newsHeroTitle', 'News', 'Berita'],
['whoWeAreDesc',
'PT Tritunggal Arthamakmur has the prime objective to be the leading distributor of specialty chemicals in Indonesia. We strive to provide a ready supply of chemicals that meets international quality standards. We serve diverse industries in Indonesia with high-quality ingredients and exceptional customer service to help them meet the changing market needs.',
'PT Tritunggal Arthamakmur memiliki tujuan utama untuk menjadi distributor bahan kimia khusus terkemuka di Indonesia. Kami berupaya menyediakan pasokan bahan kimia yang memenuhi standar kualitas internasional. Kami melayani berbagai industri di Indonesia dengan menyediakan bahan-bahan berkualitas tinggi serta layanan pelanggan yang luar biasa, guna membantu mereka memenuhi kebutuhan pasar yang terus berkembang.'],
['recentNews', 'Recent News', 'Berita Terbaru'],
['viewAllNews', 'View All News', 'Lihat Semua Berita'],
['ourPartners', 'Our Partners', 'Mitra Kami'],
['ctaHeading',
'Professionalism means to be the best in the business.',
'Profesionalisme berarti menjadi yang terbaik dalam bisnis.'],

['ctaSub',
'Customer satisfaction is the goal. We provide exceptional customer service and are always ready to support you.',
'Kepuasan pelanggan adalah tujuan kami. Kami memberikan layanan terbaik dan selalu siap mendukung Anda.'],

['contactUsBtn',
'CONTACT US',
'HUBUNGI KAMI'],
['newsHeroText',
'Explore the latest news, expert insights, product knowledge, practical tips, and company updates to keep you informed and inspired. Insights, Innovation & Industry Updates.',
'Jelajahi berita terbaru, wawasan ahli, pengetahuan produk, tips praktis, dan pembaruan perusahaan untuk membuat Anda tetap terinformasi dan terinspirasi. Wawasan, Inovasi & Informasi Industri.'],

['newsletterTitle',
'Get our free monthly newsletter.',
'Dapatkan newsletter bulanan gratis kami.'],

['newsletterSub',
'Subscribe to get new products information and ideas for your next trendy products.',
'Berlangganan untuk mendapatkan informasi produk terbaru dan inspirasi untuk produk tren berikutnya.'],

['namePlaceholder',
'Your Name',
'Nama Anda'],

['emailPlaceholder',
'Your Email',
'Email Anda'],

['subscribeBtn',
'SUBSCRIBE',
'BERLANGGANAN'],

['noNewsYet',
'No news has been published yet.',
'Belum ada berita yang dipublikasikan.'],
['formHeading', 'Let us know what you need', 'Beritahu kami kebutuhan Anda'],
['contactSubtext', 'Lets have a discussion. Reach out to us for any inquiries, partnerships, or more information. We are here to help you.', 'Mari berdiskusi. Hubungi kami untuk pertanyaan, kemitraan, atau informasi lebih lanjut. Kami siap membantu Anda.'],
['chooseSegments', 'Choose Segments', 'Pilih Segmen'],
['subjectPlaceholder', 'Subject', 'Subjek'],
['messagePlaceholder', 'Your message', 'Pesan Anda'],
['emailContactPlaceholder', 'Your Email', 'Email Anda'],
['sendBtn', 'Send', 'Kirim'],

['filterSegment',
'Segment',
'Segmen'
],

['allSegments',
'All Segments',
'Semua Segmen'
],

['thSegment',
'Segment',
'Segmen'
],
['forgotTitle', 'Forgot Password', 'Lupa Password'],
['forgotSub',
'Enter email, we\'ll send email instructions on how to reset your password.',
'Masukkan email Anda, kami akan mengirimkan petunjuk untuk mengatur ulang password.'],

['emailLabel', 'E-mail', 'E-mail'],

['submitBtn', 'Submit', 'Kirim'],

['noAccountText',
'Do not have an account?',
'Belum memiliki akun?'],
['signInTitle', 'Sign In', 'Masuk'],
['passwordLabel', 'Password', 'Password'],
['passwordPlaceholder', 'Your Password', 'Password Anda'],
['forgotPass', 'Forgot Password?', 'Lupa Password?'],
['termsTextBefore', 'By signing in, you agree to the', 'Dengan masuk, Anda menyetujui'],
['termsLink', 'Term of Service .', 'Syarat & Ketentuan.'],
['signInBtn', 'Sign In', 'Masuk'],
['toGetAccess', 'to get access', 'untuk mendapatkan akses'],
['signupTitle', 'Create an Account', 'Buat Akun'],

['nameLabel', 'Name', 'Nama'],
['namePlaceholder', 'Your Name', 'Nama Anda'],

['repeatPasswordPlaceholder', 'Repeat Password', 'Ulangi Password'],

['signupBtn', 'Sign Up', 'Daftar'],

['hasAccountText', 'Already have an account?', 'Sudah memiliki akun?'],

['termsTextBefore',
'By signing up, you agree to the',
'Dengan mendaftar, Anda menyetujui'],

['termsLink',
'Term of Service .',
'Syarat & Ketentuan.'],
['alertTitle',
'Passwords Do Not Match',
'Password Tidak Cocok'],

['alertDesc',
'Password and Repeat Password do not match. Please check again!',
'Password dan Ulangi Password tidak cocok. Silakan periksa kembali!'],

['alertCloseBtn',
'Close',
'Tutup'],
        ['segIndustrial', 'Industrial', 'Industri'],
        ['tabAbout', 'About Us', 'Tentang Kami'],
        ['home', 'Home', 'Beranda'],
        ['tabHistory', 'Historical Highlights', 'Perjalanan Perusahaan'],
        ['tabVision', 'Vision & Mission', 'Visi & Misi'],
        ['tabPresence', 'Strategic Presence', 'Kehadiran Strategis'],
        ['contact', 'Contact Us', 'Hubungi Kami'],
        ['signUp', 'Sign Up', 'Daftar'],
        ['signIn', 'Sign In', 'Masuk'],
        ['aboutHeroText','Building a healthier future through science, nature, and innovation. Discover our journey, our values, and our commitment to providing high-quality pharmaceutical and functional food solutions globality.', 'Membangun masa depan yang lebih sehat melalui sains, alam, dan inovasi. Temukan perjalanan kami, nilai-nilai kami, serta komitmen kami dalam menghadirkan solusi farmasi dan pangan fungsional berkualitas tinggi secara global.'],

        ['productFinderTitle', 'Product Finder', 'Pencari Produk'],
        ['searchPlaceholder', 'Search Product Name or INCI Name', 'Cari Nama Produk atau Nama INCI'],
        ['filterPrincipal', 'Principal', 'Prinsipal'],
        ['allPrincipals', 'All Principals', 'Semua Prinsipal'],
        ['filterFunction', 'Function', 'Fungsi'],
        ['allFunctions', 'All Functions', 'Semua Fungsi'],
        ['filterApplication', 'Application', 'Aplikasi'],
        ['allApplications', 'All Applications', 'Semua Aplikasi'],
        ['resetBtn', 'Reset', 'Atur Ulang'],
        ['thPrincipal', 'Principal', 'Prinsipal'],
        ['thProductName', 'Product Name', 'Nama Produk'],
        ['thInci', 'INCI Name', 'Nama INCI'],
        ['noDataMsg', 'No products found.', 'Tidak ada produk yang ditemukan.'],
        ['addressLabel', 'Address:', 'Alamat:'],
        ['navColTitle', 'Navigation', 'Navigasi'],
        ['workingHours', 'We are open: Mon - Fri: 8am - 5pm', 'Jam Kerja: Sen - Jum: 08:00 - 17:00'],
        ['rightsText', 'All rights reserved', 'Hak cipta dilindungi']
    ];

    const transCountStmt = db.prepare(`SELECT COUNT(*) as count FROM translations`);
    let tCount = 0;
    if (transCountStmt.step()) {
        tCount = transCountStmt.getAsObject().count;
    }
    transCountStmt.free();

defaultTranslations.forEach(([key, enText, idText]) => {
    db.run(
        `INSERT OR IGNORE INTO translations
        (translation_key, en_text, id_text)
        VALUES (?, ?, ?)`,
        [key, enText, idText]
    );
});

saveDatabase();

    const defaultPartners = [
        ['Linqtec', '/images/partners/linqtec.png', 'https://www.linqtec.com/en/'],
        ['Corbion', '/images/partners/corbion_logo.png', 'https://www.corbion.com/biochemicals'],
        ['Evyap', '/images/partners/evyap.png', 'https://evyaplifechemistry.com/'],
        ['Kahlwax', '/images/partners/kahl.png', 'https://www.kahlworld.com/company/'],
        ['Sun Chemical', '/images/partners/sunchemical.jpg', 'https://www.sunchemical.com/'],
        ['Toyo Sugar', '/images/partners/toyosugar.jpg', 'https://www.toyosugar.co.jp/en/index.html'],
        ['Zagro', '/images/partners/zagro.jpg', 'https://www.zagro.com/'],
        ['BCF', '/images/partners/bcf.png', 'https://www.bcf-lifesciences.com/en/families-of-products/pharmaceutical/'],
        ['Trimak', '/images/partners/trimak_logo.png', 'https://www.triarth.com/'],
        ['Nucera', '/images/partners/nucera.png', 'https://nucerasolutions.com/'],
        ['DSM', '/images/partners/dsm.png', 'https://www.dsm-firmenich.com/en/home.html'],
        ['Lubrizol Beauty', '/images/partners/lubrizol_beauty.png', 'https://www.lubrizol.com/industries/beauty-and-personal-care'],
        ['Lubrizol Home', '/images/partners/lubrizol_home_logo_.png', 'https://www.lubrizol.com/industries/consumer-goods-and-home-care'],
        ['Aiglon', '/images/partners/aiglon.jpg', 'https://www.aiglon.eu/en/']
    ];

    const partnerCountStmt = db.prepare(`SELECT COUNT(*) as count FROM partners`);
    let count = 0;
    if (partnerCountStmt.step()) {
        count = partnerCountStmt.getAsObject().count;
    }
    partnerCountStmt.free();

    if (count === 0) {
        defaultPartners.forEach(([name, logo, website]) => {
            db.run(`INSERT INTO partners (name, logo_url, website_url) VALUES (?, ?, ?)`, [name, logo, website]);
        });
        saveDatabase();
    }

    db.run(`CREATE TABLE IF NOT EXISTS segments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        slug TEXT UNIQUE NOT NULL,
        description TEXT,
        banner_image TEXT
    )`);

    const defaultSettings = [
        ['logo_white', '/images/logo2.png'],
        ['logo_dark', '/images/logo2.png'],
        ['hero_title', 'The leading distributor of specialty chemicals in Indonesia'],
        ['who_we_are_title', 'Who We Are'],
        ['who_we_are_text', 'PT Tritunggal Arthamakmur is a premier distributor for top global manufacturers of specialty chemicals in Indonesia. We strive to provide an extensive choice of chemicals that meets international quality standards.'],
        ['cta_title', 'Professionalism means to be the best in the business.'],
        ['cta_text', 'Customer satisfaction is the goal. We provide exceptional customer service and are always ready to support you.'],
        ['footer_company_name', 'PT Tritunggal Arthamakmur'],
        ['footer_address', 'Komplek Graha Kencana Blok AB\nJl. Raya Pejuangan No. 88\nKebon Jeruk, Jakarta Barat\nJakarta 11530 Indonesia'],
        ['footer_phone', '+62 21 53677181 (Hunting)'],
        ['footer_working_hours', 'We are open: Mon - Fri: 8am - 5pm'],
        ['footer_linkedin', 'https://www.linkedin.com/company/tritunggalarthamakmur/home/'],
        ['footer_facebook', 'https://www.facebook.com/tritunggalarthamakmur'],
        ['footer_instagram', 'https://www.instagram.com/tritunggalarthamakmur/'],
        ['footer_copyright', '© 2026 Tritunggal Arthamakmur. All rights reserved'],
        ['news_newsletter_title', 'Get our free monthly newsletter.'],
        ['news_newsletter_text', 'Subscribe to get new products information and ideas for your next trendy products.'],
        ['contact_email_destination', 'rendy.riady24@gmail.com'],
        ['segment_processing_intro', 'We offer a wide range of specialty chemicals designed to optimize industrial processes, enhance product quality, and improve operational efficiency. Our portfolio includes functional chemical solutions tailored to meet the diverse needs of various industries, supporting applications such as process optimization, performance enhancement, and product quality improvement. With our commitment to quality and reliable supply, we work closely with our partners and customers to identify the right solutions for their specific processing needs, helping them achieve consistent results and greater operational efficiency.'],
        ['contact_heading', 'Let us know what you need'],
        ['contact_subtext', 'Lets have a discussion. Reach out to us for any inquiries, partnerships, or more information. We are here to help you.'],
        ['about_hero_text', 'Building a healthier future through science, nature, and innovation. Discover our journey, our values, and our commitment to providing high-quality pharmaceutical and functional food solutions globality.'],
        ['news_hero_text', 'Explore the latest news, expert insights, product knowledge, practical tips, and company updates to keep you informed and inspired. Insights, Innovation & Industry Updates.'],
        ['hero_bg_image_1', '/images/slider banner-01.webp'],
        ['hero_bg_image_2', '/images/slider banner-02.webp'],
        ['hero_bg_image_3', '/images/slider banner-03.webp'],
        ['hero_bg_image_4', '/images/slider banner-04.webp'],
        ['hero_bg_image_5', '/images/slider banner-05.webp'],
        ['cta_bg_image', '/images/cta-bg.png'],
        ['contact_bg_image', '/images/contact-bg.webp'],
        ['news_bg_image', '/images/news-bg.webp'],
        ['newsletter_bg_image', '/images/news2.png'],
        ['about_bg_image', '/images/about-bg.jpg'],
        ['about_tab_img_1', '/images/about-us.png'],
        ['about_tab_img_2', '/images/history.png'],
        ['about_tab_img_3', '/images/vision-mission.png'],
        ['about_tab_img_4', '/images/presence.png'],
        ['contact_email_personal', 'rendy.riady24@gmail.com'],
        ['contact_email_pharma', 'rendy.riady24@gmail.com'],
        ['contact_email_homecare', 'rendy.riady24@gmail.com'],
        ['contact_email_processing', 'rendy.riady24@gmail.com'],
        ['contact_email_veterinary', 'rendy.riady24@gmail.com'],
        ['about_hero_title', 'About Us'],
['contact_hero_title', 'Contact Us'],
['news_hero_title', 'News'],
        
        ['segment_personal_care_bg', '/images/segments/personal-care-bg.jpg'],
        ['segment_pharma_bg', '/images/segments/pharma-bg.jpg'],
        ['segment_homecare_bg', '/images/segments/homecare-bg.jpg'],
        ['segment_vet_bg', '/images/segments/veterinary-bg.jpg'],
        ['segment_processing_bg', '/images/segments/processing-bg.jpg'],

        ['segment_personal_care_title', 'Personal Care, Cosmetic & Fragrance'],
        ['segment_personal_care_intro', 'We provide a comprehensive range of high-quality ingredients for personal care, cosmetics, and fragrance applications, covering hair care, skin care, color cosmetics, and fragrance formulations. Our portfolio includes rheology modifiers, emulsifiers, emollients, conditioning polymers, active ingredients, pearlescent pigments, preservatives, fragrance ingredients, and more. Backed by our experienced team and technical expertise, we work closely with our partners and customers to develop innovative formulations, enhance product performance, and bring new ideas to life.'],
        ['segment_pharma_title', 'Pharmaceutical & Nutraceutical'],
        ['segment_pharma_intro', 'We offer a comprehensive range of high-quality ingredients for pharmaceutical and nutraceutical applications, including Active Pharmaceutical Ingredients (APIs), pharmaceutical excipients, botanical extracts, vitamins, minerals, and other functional ingredients to support the development of pharmaceutical products, dietary supplements, and health-focused formulations. With our extensive product portfolio and commitment to quality, we work closely with our partners and customers to provide reliable ingredient solutions that support product innovation, formulation development, and evolving market needs.'],
        ['segment_homecare_title', 'Home Care and I&I'],
        ['segment_homecare_intro', 'Supplying various specialty surfactants and performance additives such as hydrotrope, fabric softener, product thickener, emulsifier, dispersant, wetting agent, biocide and preservative to meet consumer needs for optimizing product performance for household cleaning and industrial & institutional applications.'],
        ['segment_vet_title', 'Feedmill & Animal Health'],
        ['segment_vet_intro', 'We provide a comprehensive range of specialty feed additives and animal health solutions designed to support animal nutrition, health, and performance. Our portfolio includes antioxidants, acidifiers, vitamins and mineral premixes, mycotoxin binders, mold inhibitors, and other functional ingredients for the feedmill, livestock, poultry, and aquaculture industries. Through our commitment to quality and reliable ingredient solutions, we work closely with our partners and customers to address industry challenges, optimize feed quality, support animal health, and improve overall production efficiency.'],
        ['segment_processing_title', 'Processing Chemicals'],
        ['processing_metalworking_desc', 'Offering specialty chemicals and customized blends to help Metalworking Fluid formulators create final products that are tailored to their specific needs with durable and high-performance solutions. We provide specialty additives for niche application areas in anti-foam, corrosion inhibitor, emulsifier, wetting agent, lubricant, biocide, and preservative.'],
        ['processing_battery_desc', 'Providing specialty additives for niche application areas in the battery manufacturing and processing.'],
        ['processing_textile_desc', 'Offering specialty chemicals for different steps of textile processing preparation, mercerization, bleaching, pre-treatment, finishing, washing off, and after-treatment, which includes specialty surfactants, levelling agents, and various softeners.'],
        ['processing_water_desc', 'Providing additives for high performance solutions in a broad case of applications for industrial water treatment.'],
        ['processing_cropcare_desc', 'Specialty surfactants, customized blends, and ingredients designed for Crop Care to help farmers prevent weeds, fungi, and pests, which destroy their crops.'],

        ['app_pc_cosmetics_title', 'Color Cosmetics'],
        ['app_pc_cosmetics_img', '/images/segments/cosmetic.png'],
        ['app_pc_skincare_title', 'Skin Care'],
        ['app_pc_skincare_img', '/images/segments/skincare.png'],
        ['app_pc_bath_title', 'Bath & Shower'],
        ['app_pc_bath_img', '/images/segments/bath.png'],
        ['app_pc_haircare_title', 'Hair Care'],
        ['app_pc_haircare_img', '/images/segments/haircare.png'],

        ['app_pharma_pharma_title', 'Pharmaceutical'],
        ['app_pharma_pharma_img', '/images/segments/pharma.png'],
        ['app_pharma_food_title', 'Functional Food'],
        ['app_pharma_food_img', '/images/segments/food.png'],
        ['app_pharma_excipient_title', 'Excipient'],
        ['app_pharma_excipient_img', '/images/segments/excipient.png'],

        ['app_homecare_home_title', 'Home Care'],
        ['app_homecare_home_img', '/images/segments/homecare1.png'],
        ['app_homecare_inst_title', 'Institutional Cleaning'],
        ['app_homecare_inst_img', '/images/segments/cleaning.png'],
        ['app_homecare_ind_title', 'Industrial Cleaning'],
        ['app_homecare_ind_img', '/images/segments/industrial.png'],

        ['app_vet_aqua_title', 'Aquaculture'],
        ['app_vet_aqua_img', '/images/segments/aqua.png'],
        ['app_vet_livestock_title', 'Livestock & Poultry'],
        ['app_vet_livestock_img', '/images/segments/livestock.png'],

        ['app_proc_metalworking_title', 'Metalworking Fluid'],
        ['app_proc_metalworking_img', '/images/segments/metalworking.png'],
        ['app_proc_battery_title', 'Battery'],
        ['app_proc_battery_img', '/images/segments/battery.png'],
        ['app_proc_textile_title', 'Textile Formulator'],
        ['app_proc_textile_img', '/images/segments/textile.png'],
        ['app_proc_water_title', 'Water Treatment'],
        ['app_proc_water_img', '/images/segments/water.png'],
        ['app_proc_cropcare_title', 'Crop Care Formulator'],
        ['app_proc_cropcare_img', '/images/segments/crop_care.png']
    ];

    defaultSettings.forEach(([key, val]) => {
        db.run(`INSERT OR IGNORE INTO site_settings (key, value) VALUES (?, ?)`, [key, val]);
    });
    saveDatabase();
}

// ==========================================
// MIDDLEWARE CONFIGURATION
// ==========================================
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.set('trust proxy', 1);
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { 
        maxAge: 1000 * 60 * 60 * 8 
    }
}));

function isEditorOrAdmin(req) {
    return req.session.user && (req.session.user.role === 'editor' || req.session.user.role === 'admin');
}

function renderMessagePage(title, message, type = 'success', redirectUrl = '/', buttonText = 'Kembali') {
    const iconClass = type === 'success' ? 'fa-circle-check' : (type === 'warning' ? 'fa-triangle-exclamation' : 'fa-circle-xmark');
    const iconColor = type === 'success' ? '#008744' : (type === 'warning' ? '#d69e2e' : '#e53e3e');

    return `
        <!DOCTYPE html>
        <html lang="id">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${title} - PT Tritunggal Arthamakmur</title>
            <link rel="stylesheet" href="/css/style.css">
            <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
            <link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600;700&display=swap" rel="stylesheet">
            <style>
                body { background-color: #f4f6f9; font-family: 'Open Sans', sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
                .message-card { background: #ffffff; max-width: 480px; width: 100%; padding: 45px 35px; border-radius: 16px; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.08); text-align: center; box-sizing: border-box; }
                .message-icon { font-size: 3.5rem; color: ${iconColor}; margin-bottom: 20px; }
                .message-card h1 { font-size: 1.8rem; font-weight: 700; color: #1a1a1a; margin-bottom: 12px; }
                .message-card p { font-size: 1.05rem; color: #555555; line-height: 1.6; margin-bottom: 30px; }
                .btn-action { display: inline-block; background-color: #008744; color: #ffffff; text-decoration: none; padding: 12px 36px; border-radius: 30px; font-weight: 700; font-size: 1rem; }
            </style>
        </head>
        <body>
            <div class="message-card">
                <div class="message-icon"><i class="fa-solid ${iconClass}"></i></div>
                <h1>${title}</h1>
                <p>${message}</p>
                <a href="${redirectUrl}" class="btn-action">${buttonText}</a>
            </div>
        </body>
        </html>
    `;
}

// ==========================================
// ROUTE HALAMAN PUBLIK & STATIS
// ==========================================
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/about', (req, res) => res.sendFile(path.join(__dirname, 'public', 'about.html')));
app.get('/news', (req, res) => res.sendFile(path.join(__dirname, 'public', 'news.html')));
app.get('/news-detail.html', (req, res) => res.sendFile(path.join(__dirname, 'public', 'news-detail.html')));
app.get('/contact', (req, res) => res.sendFile(path.join(__dirname, 'public', 'contact.html')));
app.get('/signup', (req, res) => res.sendFile(path.join(__dirname, 'public', 'signup.html')));
app.get('/signin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'signin.html')));
app.get('/segments/personal-care', (req, res) => res.sendFile(path.join(__dirname, 'public', 'segments', 'personal-care.html')));
app.get('/segments/pharmaceutical-functional-food', (req, res) => res.sendFile(path.join(__dirname, 'public', 'segments', 'pharmaceutical-functional-food.html')));
app.get('/segments/home-care-ii', (req, res) => res.sendFile(path.join(__dirname, 'public', 'segments', 'home-care-ii.html')));
app.get('/segments/veterinary-feedmill', (req, res) => res.sendFile(path.join(__dirname, 'public', 'segments', 'veterinary-feedmill.html')));
app.get('/segments/processing-chemicals', (req, res) => res.sendFile(path.join(__dirname, 'public', 'segments', 'processing-chemicals.html')));

// Contact Us
app.post('/contact', async (req, res) => {
    const { segment, subject, message, email, 'g-recaptcha-response': recaptchaToken } = req.body;

    try {
        if (!recaptchaToken) {
            return res.status(400).send(renderMessagePage('Verification Failed', 'Please check the reCAPTCHA box first.', 'warning', '/contact', 'Back'));
        }

        const verifyUrl = `https://www.google.com/recaptcha/api/siteverify?secret=${process.env.RECAPTCHA_SECRET_KEY}&response=${recaptchaToken}`;
        const recaptchaResponse = await fetch(verifyUrl, { method: 'POST' });
        const recaptchaResult = await recaptchaResponse.json();

        if (!recaptchaResult.success) {
            return res.status(400).send(renderMessagePage('Verification Failed', 'Invalid reCAPTCHA validation. Please try again.', 'error', '/contact', 'Back'));
        }

        // Mapping segmen ke key setting database
        const segmentKeyMap = {
            'Personal Care': 'contact_email_personal',
            'Pharma': 'contact_email_pharma',
            'Home Care': 'contact_email_homecare',
            'Processing': 'contact_email_processing',
            'Veterinary': 'contact_email_veterinary',
        };

        const settingKey = segmentKeyMap[segment] || 'contact_email_personal';
        let targetEmail = 'rendy.riady24@gmail.com'; // Fallback default

        const stmt = db.prepare(`SELECT value FROM site_settings WHERE key = ?`);
        stmt.bind([settingKey]);
        if (stmt.step()) {
            const row = stmt.getAsObject();
            if (row.value) targetEmail = row.value;
        }
        stmt.free();

        await resend.emails.send({
            from: 'PT Tritunggal Arthamakmur <onboarding@resend.dev>',
            to: [targetEmail],
            subject: `[Inquiry - ${segment}] ${subject}`,
            html: `
                <h3>Pesan Baru dari Website Contact Us</h3>
                <p><strong>Segmen Tujuan:</strong> ${segment}</p>
                <p><strong>Email Pengirim:</strong> ${email}</p>
                <p><strong>Subject:</strong> ${subject}</p>
                <p><strong>Pesan:</strong></p>
                <p>${message}</p>
            `
        });

        res.send(renderMessagePage('Message Sent Successfully', `Thank you for contacting us. Inquiry for the segment <strong>${segment}</strong> It has been sent to the relevant person in charge.`, 'success', '/contact', 'Back'));

    } catch (err) {
        res.status(500).send(renderMessagePage('Error Server', err.message, 'error', '/contact', 'Back'));
    }
});

// Sign Up
app.post('/signup', async (req, res) => {
    const { name, email, password } = req.body;

    try {
        const checkStmt = db.prepare(`SELECT COUNT(*) as count FROM users WHERE email = ?`);
        checkStmt.bind([email]);
        let emailExists = false;
        if (checkStmt.step()) {
            if (checkStmt.getAsObject().count > 0) {
                emailExists = true;
            }
        }
        checkStmt.free();

        if (emailExists) {
            return res.status(400).send(renderMessagePage(
                'Email Already Registered', 
                'That email address is already registered in our system. Please use a different email or sign in directly.', 
                'warning', 
                '/signup', 
                'Try Again'
            ));
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        
        db.run(`INSERT INTO users (name, email, password, role, status) VALUES (?, ?, ?, ?, ?)`,
            [name, email, hashedPassword, 'editor', 'pending']
        );
        saveDatabase();

        res.send(renderMessagePage('Registration Successful', 'Your account has been successfully created and is currently awaiting approval from the Administrator.', 'success', '/signin', 'Sign In'));

    } catch (err) {
        res.status(500).send(renderMessagePage('Error Server', err.message, 'error', '/signup', 'Back'));
    }
});

// Sign In
app.post('/signin', async (req, res) => {
    const { email, password, redirect } = req.body;
    
    try {
        const stmt = db.prepare(`SELECT * FROM users WHERE email = ?`);
        stmt.bind([email]);
        let user = null;
        if (stmt.step()) user = stmt.getAsObject();
        stmt.free();

        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(400).send(renderMessagePage('Login Failed', 'Incorrect email or password.', 'error', '/signin', 'Try Again'));
        }
        if (user.role === 'editor' && user.status === 'pending') {
            return res.status(403).send(renderMessagePage('Pending', 'Editor account is still awaiting Admin approval.', 'warning', '/signin', 'Back'));
        }

        req.session.user = { id: user.id, name: user.name, role: user.role };
        
        if (user.role === 'admin') {
            res.redirect('/admin/dashboard');
        } else if (user.role === 'editor') {
            res.redirect('/editor/dashboard');
        } else {
            const destination = (redirect && redirect.startsWith('/')) ? redirect : '/';
            res.redirect(destination);
        }

    } catch (err) {
        res.status(500).send(renderMessagePage('Error', 'Server error while logging in: ' + err.message, 'error', '/signin', 'Back'));
    }
});

// ==========================================
// FORGOT PASSWORD & RESET PASSWORD
// ==========================================
app.get('/forgot-password', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'forgot-password.html'));
});

app.post('/forgot-password', async (req, res) => {
    const { email, 'g-recaptcha-response': recaptchaToken } = req.body;

    try {
        if (!recaptchaToken) {
            return res.status(400).send(renderMessagePage('Verification Failed', 'Please check the reCAPTCHA first.', 'warning', '/forgot-password', 'Back'));
        }

        const verifyUrl = `https://www.google.com/recaptcha/api/siteverify?secret=${process.env.RECAPTCHA_SECRET_KEY}&response=${recaptchaToken}`;
        const recaptchaResponse = await fetch(verifyUrl, { method: 'POST' });
        const recaptchaResult = await recaptchaResponse.json();

        if (!recaptchaResult.success) {
            return res.status(400).send(renderMessagePage('Verification Failed', 'Invalid reCAPTCHA validation.', 'error', '/forgot-password', 'Back'));
        }

        const stmt = db.prepare(`SELECT * FROM users WHERE email = ?`);
        stmt.bind([email]);
        let user = null;
        if (stmt.step()) user = stmt.getAsObject();
        stmt.free();

        if (!user) {
            return res.send(renderMessagePage('Email Sent', 'If the email is registered, password reset instructions have been sent to your email.', 'success', '/signin', 'Back to Sign In'));
        }

        const resetToken = crypto.randomBytes(32).toString('hex');
        const resetExpires = new Date(Date.now() + 3600000).toISOString();

        db.run(`UPDATE users SET reset_token = ?, reset_expires = ? WHERE id = ?`, [resetToken, resetExpires, user.id]);
        saveDatabase();

        const resetLink = `${req.protocol}://${req.get('host')}/reset-password?token=${resetToken}`;
        
        await resend.emails.send({
            from: 'PT Tritunggal Arthamakmur <onboarding@resend.dev>',
            to: [email],
            subject: 'Reset Password - PT Tritunggal Arthamakmur',
            html: `
                <h3>Password Reset Request</h3>
                <p>Hello <strong>${user.name}</strong>,</p>
                <p>We have received a request to reset your account password. Click the button below to create a new password:</p>
                <p><a href="${resetLink}" style="background-color:#008744; color:#fff; padding:10px 20px; text-decoration:none; border-radius:20px; font-weight:bold; display:inline-block;">Reset Password</a></p>
                <p>This link is valid for 1 hour.</p>
                <p>If you did not request a password reset, please ignore this email.</p>
            `
        });

        res.send(renderMessagePage('Email Sent', 'Password reset instructions have been sent to your email. Please check your inbox/spam folder.', 'success', '/signin', 'Back to Sign In'));

    } catch (err) {
        res.status(500).send(renderMessagePage('Error Server', err.message, 'error', '/forgot-password', 'Back'));
    }
});

app.get('/reset-password', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'reset-password.html'));
});

app.post('/reset-password', async (req, res) => {
    const { token, new_password, confirm_password } = req.body;

    if (new_password !== confirm_password) {
        return res.status(400).send(renderMessagePage('Reset Failed', 'Password confirmation does not match.', 'error', `/reset-password?token=${token}`, 'Try Again'));
    }

    try {
        const stmt = db.prepare(`SELECT * FROM users WHERE reset_token = ? AND reset_expires > ?`);
        stmt.bind([token, new Date().toISOString()]);
        let user = null;
        if (stmt.step()) user = stmt.getAsObject();
        stmt.free();

        if (!user) {
            return res.status(400).send(renderMessagePage('Invalid Token', 'The password reset link has expired or is invalid.', 'error', '/forgot-password', 'Request a New Link'));
        }

        const hashedPassword = await bcrypt.hash(new_password, 10);
        db.run(`UPDATE users SET password = ?, reset_token = NULL, reset_expires = NULL WHERE id = ?`, [hashedPassword, user.id]);
        saveDatabase();

        res.send(renderMessagePage('Password Successfully Changed', 'Your password has been successfully updated. Please log in using your new password.', 'success', '/signin', 'Sign In'));

    } catch (err) {
        res.status(500).send(renderMessagePage('Error Server', err.message, 'error', '/forgot-password', 'Back'));
    }
});

// ==========================================
// EDITOR DASHBOARD & NEWS MANAGEMENT
// ==========================================
app.get('/editor/dashboard', (req, res) => {
    if (!isEditorOrAdmin(req)) return res.redirect('/signin');
    
    const result = db.exec(`
        SELECT news.id, news.title, news.created_at, users.name as author_name 
        FROM news 
        JOIN users ON news.author_id = users.id 
        ORDER BY news.created_at DESC
    `);
    
    let allNews = [];
    if (result.length > 0) {
        const columns = result[0].columns;
        allNews = result[0].values.map(row => {
            let obj = {};
            columns.forEach((col, i) => obj[col] = row[i]);
            return obj;
        });
    }

    let newsRows = allNews.map(n => {
        const cleanTitle = (n.title || '').replace(/<[^>]*>?/gm, '').trim();
        return `
        <tr>
            <td style="padding: 12px; border: 1px solid #e2e8f0;">${cleanTitle}</td>
            <td style="padding: 12px; border: 1px solid #e2e8f0;">${n.author_name}</td>
            <td style="padding: 12px; border: 1px solid #e2e8f0;">${n.created_at}</td>
            <td style="padding: 12px; border: 1px solid #e2e8f0; text-align: center;">
                <a href="/editor/news/edit/${n.id}" style="background:#3182ce; color:#fff; padding:6px 12px; text-decoration:none; border-radius:4px; font-weight:600; margin-right:5px; display:inline-block;">Edit</a>
                <button type="button" onclick="openDeleteNewsModal(${n.id}, '${cleanTitle.replace(/'/g, "\\'")}')" style="background:#e53e3e; color:#fff; border:none; padding:6px 14px; border-radius:6px; cursor:pointer; font-weight:600;">Delete</button>
            </td>
        </tr>
    `;
    }).join('');

    const topBackLink = req.session.user.role === 'admin' 
        ? '<a href="/admin/dashboard" style="background: #718096; color: #fff; padding: 8px 16px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 0.9rem; display: inline-flex; align-items: center; gap: 6px;"><i class="fa-solid fa-arrow-left"></i> Kembali ke Dashboard</a>' 
        : '';

    res.send(`
        <!DOCTYPE html>
        <html lang="id">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Berita Dashboard - PT Tritunggal Arthamakmur</title>
            <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
            <link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600;700&display=swap" rel="stylesheet">
            <link href="https://cdn.jsdelivr.net/npm/summernote@0.8.18/dist/summernote-lite.min.css" rel="stylesheet">
            <script src="https://code.jquery.com/jquery-3.4.1.slim.min.js" crossorigin="anonymous"></script>
            <script src="https://cdn.jsdelivr.net/npm/summernote@0.8.18/dist/summernote-lite.min.js"></script>
            <style>
                body { font-family: 'Open Sans', sans-serif; background: #f4f6f9; margin: 0; padding: 40px; color: #333; }
                .container { max-width: 950px; margin: 0 auto; background: #fff; padding: 30px; border-radius: 10px; box-shadow: 0 4px 15px rgba(0,0,0,0.08); }
                .header-flex { display: flex; justify-content: space-between; align-items: center; margin-bottom: 5px; flex-wrap: wrap; gap: 15px; }
                h1 { color: #009639; margin: 0; }
                .form-group { margin-bottom: 20px; }
                label { display: block; font-weight: 600; margin-bottom: 8px; color: #2d3748; }
                input[type="text"], textarea { 
                    width: 100%; 
                    padding: 10px; 
                    border: 1px solid #cbd5e0; 
                    border-radius: 6px; 
                    box-sizing: border-box; 
                    font-family: 'Open Sans', sans-serif; 
                    font-size: 0.95rem;
                }
                textarea { height: 130px; }
                button[type="submit"] { background: #009639; color: #fff; border: none; padding: 12px 24px; font-weight: 600; border-radius: 6px; cursor: pointer; }
                .table-responsive { width: 100%; overflow-x: auto; margin-top: 20px; }
                table { width: 100%; border-collapse: collapse; white-space: nowrap; }
                th, td { padding: 12px; border: 1px solid #e2e8f0; text-align: left; }
                th { background-color: #f8f9fa; color: #2d3748; }
                .modal-overlay { display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); justify-content: center; align-items: center; z-index: 1000; }
                .modal-overlay.active { display: flex; }
                .modal-box { background: #fff; width: 100%; max-width: 400px; padding: 30px; border-radius: 8px; text-align: center; box-sizing: border-box; }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header-flex">
                    <h1>Manajemen Berita</h1>
                    ${topBackLink}
                </div>
                <p style="margin-top: 5px; margin-bottom: 25px;">Selamat datang, <strong>${req.session.user.name}.</strong></p>
                <style>
  .logout-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 10px 16px;
    background-color: #fee2e2; /* Warna latar belakang merah lembut */
    color: #dc2626; /* Warna teks merah */
    border: 1px solid #fecaca; /* Garis pinggir kotak */
    border-radius: 8px; /* Membuat sudut kotak melengkung */
    text-decoration: none;
    font-weight: 600;
    font-family: sans-serif;
    transition: all 0.2s ease-in-out;
  }

  .logout-btn:hover {
    background-color: #dc2626; /* Berubah jadi merah saat disorot */
    color: #ffffff; /* Teks jadi putih */
    border-color: #dc2626;
  }
</style>

<a href="/logout" class="logout-btn">
  <i class="fa-solid fa-right-from-bracket"></i> Logout
</a>
            <h3>Buat Berita / Artikel Baru</h3>
                <form action="/editor/news" method="POST" enctype="multipart/form-data">
                <div class="form-group">
                    <label>Judul Berita</label>
                    <!-- Ubah dari <input type="text"> menjadi <textarea> dengan ID khusus -->
                    <textarea name="title" id="summernoteTitle" required placeholder="Masukkan judul berita..."></textarea>
                </div>
                    <div class="form-group">
                        <label>Unggah Gambar</label>
                        <input type="file" name="image" accept="image/*">
                    </div>
                    <div class="form-group">
                        <label>Konten Berita</label>
                        <textarea name="content" id="summernote" required></textarea>
                    </div>

                    <hr style="margin: 25px 0; border: 0; border-top: 1px dashed #cbd5e0;">
                    <h4 style="color: #008744; margin-bottom: 15px;">Versi Bahasa Indonesia (Opsional - Jika kosong akan memakai versi Inggris)</h4>

                    <div class="form-group">
                        <label>Judul Berita (Bahasa Indonesia)</label>
                        <textarea name="title_id" id="summernoteTitleId" placeholder="Masukkan judul berita versi Bahasa Indonesia..."></textarea>
                    </div>
                    <div class="form-group">
                        <label>Konten Berita (Bahasa Indonesia)</label>
                        <textarea name="content_id" id="summernoteId" placeholder="Tulis atau paste isi berita versi Bahasa Indonesia di sini..."></textarea>
                    </div>

                    <button type="submit">Publikasikan Berita</button>
                </form>

                <h3 style="margin-top: 45px;">Riwayat Berita</h3>
                <div class="table-responsive">
                    <table>
                        <thead>
                            <tr><th>Judul Berita</th><th>Penulis</th><th>Tanggal Publikasi</th><th style="text-align: center; width: 160px;">Aksi</th></tr>
                        </thead>
                        <tbody>
                            ${newsRows.length > 0 ? newsRows : '<tr><td colspan="4" style="text-align:center; padding: 20px;">Belum ada berita.</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>

            <div id="deleteNewsModal" class="modal-overlay">
                <div class="modal-box">
                    <h3>Konfirmasi Hapus Berita</h3>
                    <p id="deleteNewsModalText">Apakah Anda yakin ingin menghapus berita ini?</p>
                    <div style="display:flex; justify-content:center; gap:10px; margin-top:20px;">
                        <button type="button" onclick="closeDeleteNewsModal()" style="padding:8px 16px; border-radius:4px; border:none; cursor:pointer;">Batal</button>
                        <form id="deleteNewsForm" method="POST"><button type="submit" style="background:#e53e3e; color:#fff; padding:8px 16px; border-radius:4px; border:none; cursor:pointer;">Hapus</button></form>
                    </div>
                </div>
            </div>

            <script>
                function openDeleteNewsModal(id, title) {
                    document.getElementById('deleteNewsModalText').innerHTML = 'Hapus berita <strong>"' + title + '"</strong>?';
                    document.getElementById('deleteNewsForm').action = '/editor/news/delete/' + id;
                    document.getElementById('deleteNewsModal').classList.add('active');
                }
                function closeDeleteNewsModal() {
                    document.getElementById('deleteNewsModal').classList.remove('active');
                }
            </script>
            <script>
            const customToolbar = [
    ['style', ['style']],
    ['font', ['bold', 'underline', 'clear']],
    ['fontname', ['fontname']],
    ['color', ['color']],
    ['para', ['ul', 'ol', 'paragraph']],
    ['table', ['table']]
];
$('#summernote').summernote({
    placeholder: 'Tulis atau paste isi berita di sini...',
    tabsize: 2,
    height: 300,
    toolbar: customToolbar
});
                $('#summernoteTitle').summernote({
                    placeholder: 'Tulis atau paste judul berita di sini...',
                    tabsize: 2,
                    height: 100,
                    toolbar: customToolbar
                });
                $('#summernoteId').summernote({
                    placeholder: 'Tulis atau paste isi berita versi Bahasa Indonesia di sini...',
                    tabsize: 2,
                    height: 300,
                    toolbar: customToolbar
                });
                $('#summernoteTitleId').summernote({
                    placeholder: 'Tulis atau paste judul berita versi Bahasa Indonesia di sini...',
                    tabsize: 2,
                    height: 100,
                    toolbar: customToolbar
                });
            </script>

        </body>
        </html>
    `);
});

app.post('/editor/news', upload.single('image'), (req, res) => {
    if (!isEditorOrAdmin(req)) return res.status(403).send('Unauthorized');
    const { title, content, title_id, content_id } = req.body;
    const cleanTitleForSlug = title.replace(/<[^>]*>?/gm, '');
    const slug = cleanTitleForSlug.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Date.now();
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : '';

    try {
        db.run(
            `INSERT INTO news (title, slug, content, title_id, content_id, image_url, author_id) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [title, slug, content, title_id || '', content_id || '', imageUrl, req.session.user.id]
        );
        saveDatabase();
        res.redirect('/editor/dashboard');
    } catch (err) {
        res.status(500).send('Gagal menyimpan berita: ' + err.message);
    }
});

app.get('/editor/news/edit/:id', (req, res) => {
    if (!isEditorOrAdmin(req)) return res.redirect('/signin');
    
    const stmt = db.prepare(`SELECT * FROM news WHERE id = ?`);
    stmt.bind([req.params.id]);
    
    let article = null;
    if (stmt.step()) article = stmt.getAsObject();
    stmt.free();

    if (!article) return res.status(404).send('News not found.');

    res.send(`
        <!DOCTYPE html>
        <html lang="id">
        <head>
            <meta charset="UTF-8"><title>Edit Berita</title>
            <link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600;700&display=swap" rel="stylesheet">
            <link href="https://cdn.jsdelivr.net/npm/summernote@0.8.18/dist/summernote-lite.min.css" rel="stylesheet">
<script src="https://code.jquery.com/jquery-3.4.1.slim.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/summernote@0.8.18/dist/summernote-lite.min.js"></script>
            <style>
                body { font-family: 'Open Sans', sans-serif; background: #f4f6f9; margin: 0; padding: 40px; color: #333; }
                .container { max-width: 800px; margin: 0 auto; background: #fff; padding: 30px; border-radius: 10px; }
                .form-group { margin-bottom: 20px; }
                label { display: block; font-weight: 600; margin-bottom: 8px; }
                input[type="text"], textarea { width: 100%; padding: 10px; border: 1px solid #cbd5e0; border-radius: 6px; }
                textarea { height: 160px; }
                button[type="submit"] { background: #3182ce; color: #fff; border: none; padding: 12px 24px; border-radius: 6px; cursor: pointer; }
            </style>
        </head>
        <body>
            <div class="container">
                <h1>Edit Berita</h1>
                <form action="/editor/news/edit/${article.id}" method="POST" enctype="multipart/form-data">
                <div class="form-group">
                    <label>Judul Berita</label>
                    <!-- Ubah dari input text biasa menjadi textarea dengan Summernote -->
                    <textarea name="title" id="summernoteTitle" required>${article.title}</textarea>
                </div>
                    <div class="form-group">
                        <label>Ganti Gambar (Opsional)</label>
                        ${article.image_url ? `<div style="margin-bottom:10px;"><img src="${article.image_url}" style="max-width:150px; border-radius:6px;"></div>` : ''}
                        <input type="file" name="image" accept="image/*">
                    </div>
                    <div class="form-group">
                        <label>Konten Berita</label>
                        <textarea name="content" id="summernoteEdit" required>${article.content}</textarea>
                    </div>
                    <!-- Tambahkan di bawah input Judul & Konten English pada form /editor/dashboard dan /editor/news/edit/:id -->
<hr style="margin: 25px 0; border: 0; border-top: 1px dashed #cbd5e0;">
<h4 style="color: #008744; margin-bottom: 15px;">Versi Bahasa Indonesia (Opsional - Jika kosong akan memakai versi Inggris)</h4>

<div class="form-group">
    <label>Judul Berita (Bahasa Indonesia)</label>
    <textarea name="title_id" id="summernoteTitleId">${article ? (article.title_id || '') : ''}</textarea>
</div>
<div class="form-group">
    <label>Konten Berita (Bahasa Indonesia)</label>
    <textarea name="content_id" id="summernoteId">${article ? (article.content_id || '') : ''}</textarea>
</div>
                    <button type="submit">Simpan Perubahan</button>
                </form>
                <a href="/editor/dashboard" style="display:inline-block; margin-top:20px; color:#718096;">Kembali</a>
            </div>

        <script>
const customToolbar = [
    ['style', ['style']],
    ['font', ['bold', 'underline', 'clear']],
    ['fontname', ['fontname']],
    ['color', ['color']],
    ['para', ['ul', 'ol', 'paragraph']],
    ['table', ['table']]
];

$(document).ready(function() {
    $('#summernoteEdit').summernote({
        height: 250,
        placeholder: 'Write or paste the news content...',
        toolbar: customToolbar
    });
    $('#summernoteTitle').summernote({
        height: 100,
        placeholder: 'Write or paste the news headline...',
        toolbar: customToolbar
    });
    $('#summernoteId').summernote({
        height: 250,
        placeholder: 'Tulis atau paste isi berita...',
        toolbar: customToolbar
    });
    $('#summernoteTitleId').summernote({
        height: 100,
        placeholder: 'Tulis atau paste judul berita...',
        toolbar: customToolbar
    });
});
</script>
        </body>
        </html>
    `);
});

app.post('/editor/news/edit/:id', upload.single('image'), (req, res) => {
    if (!isEditorOrAdmin(req)) return res.status(403).send('Unauthorized');
    const { title, content, title_id, content_id } = req.body;
    const newsId = req.params.id;

    try {
        if (req.file) {
            const imageUrl = `/uploads/${req.file.filename}`;
            db.run(`UPDATE news SET title = ?, content = ?, title_id = ?, content_id = ?, image_url = ? WHERE id = ?`, 
                [title, content, title_id || '', content_id || '', imageUrl, newsId]);
        } else {
            db.run(`UPDATE news SET title = ?, content = ?, title_id = ?, content_id = ? WHERE id = ?`, 
                [title, content, title_id || '', content_id || '', newsId]);
        }
        saveDatabase();
        res.redirect('/editor/dashboard');
    } catch (err) {
        res.status(500).send('Gagal memperbarui berita: ' + err.message);
    }
});

app.post('/editor/news/delete/:id', (req, res) => {
    if (!isEditorOrAdmin(req)) return res.status(403).send('Unauthorized');
    try {
        db.run(`DELETE FROM news WHERE id = ?`, [req.params.id]);
        saveDatabase();
        res.redirect('/editor/dashboard');
    } catch (err) {
        res.status(500).send('Gagal menghapus berita: ' + err.message);
    }
});

// ==========================================
// ADMIN DASHBOARD
// ==========================================
app.get('/admin/dashboard', (req, res) => {
    if (!req.session.user || req.session.user.role !== 'admin') return res.redirect('/signin');
    
    const userRes = db.exec(`SELECT id, name, email, role, status FROM users`);
    let users = [];
    if (userRes.length > 0) {
        const columns = userRes[0].columns;
        users = userRes[0].values.map(row => {
            let obj = {}; columns.forEach((col, i) => obj[col] = row[i]); return obj;
        });
    }
    
    let userRows = users.map((u, index) => {
        const isSelf = req.session.user && req.session.user.id === u.id;
        const canSelect = !isSelf;

        return `
            <tr>
                <td style="text-align: center;">
                    ${canSelect ? `<input type="checkbox" name="selected_user_ids" value="${u.id}" form="userBulkForm" class="user-checkbox" onchange="updateUserBulkBtn()">` : ''}
                </td>
                <td>${index + 1}</td>
                <td>${u.name}</td>
                <td>${u.email}</td>
                <td>
                    ${u.role === 'admin' ? '<strong>Admin</strong>' : `<span style="text-transform: capitalize; font-weight: 600; color: #2b6cb0;">${u.role}</span>`}
                </td>
                <td><span style="color: ${u.status === 'pending' ? '#d69e2e' : '#008744'}; font-weight: bold;">${u.status}</span></td>
                <td>
                    ${u.status === 'pending' ? `
                        <form action="/admin/approve/${u.id}" method="POST" style="display:inline;">
                            <button type="submit" style="background:#008744; color:#fff; border:none; padding:6px 14px; border-radius:6px; cursor:pointer;">Approve</button>
                        </form>
                    ` : ''}
                    ${!isSelf && u.role !== 'admin' ? `
                        <button type="button" onclick="openDeleteUserModal(${u.id}, '${u.name.replace(/'/g, "\\'")}')" style="background:#e53e3e; color:#fff; border:none; padding:6px 14px; border-radius:6px; cursor:pointer; font-weight:600; font-size:0.85rem; margin-left:5px;">Delete</button>
                    ` : '<span style="color: #718096; font-size: 0.85rem; font-style: italic; margin-left:5px;">Akun Anda</span>'}
                </td>
            </tr>
        `;
    }).join('');

    res.send(`
        <!DOCTYPE html>
        <html lang="id">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Admin Dashboard - PT Tritunggal Arthamakmur</title>
            <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
            <link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600;700&display=swap" rel="stylesheet">
            <style>
                body { font-family: 'Open Sans', sans-serif; background: #f4f6f9; margin: 0; padding: 40px; color: #333; box-sizing: border-box; }
                .container { max-width: 1050px; margin: 0 auto; background: #fff; padding: 30px; border-radius: 10px; box-shadow: 0 4px 15px rgba(0,0,0,0.08); }
                h1 { color: #009639; margin-top: 0; }
                .section-box { background: #fff; padding: 25px; border-radius: 10px; margin-top: 25px; box-shadow: 0 4px 15px rgba(0,0,0,0.05); }
                .table-responsive { width: 100%; overflow-x: auto; margin-top: 15px; }
                table { width: 100%; border-collapse: collapse; white-space: nowrap; }
                th, td { padding: 12px; border: 1px solid #e2e8f0; text-align: left; font-size: 0.95rem; }
                th { background-color: #f8f9fa; color: #2d3748; }
                .logout-btn { display: inline-block; margin-top: 25px; background: #718096; color: #fff; padding: 8px 18px; text-decoration: none; border-radius: 6px; font-weight: 600; }

                .modal-overlay { display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0, 0, 0, 0.5); justify-content: center; align-items: center; z-index: 1000; }
                .modal-overlay.active { display: flex; }
                .modal-card { background: #fff; width: 100%; max-width: 420px; padding: 30px; border-radius: 12px; text-align: center; box-shadow: 0 10px 25px rgba(0,0,0,0.15); box-sizing: border-box; }
                .modal-icon { font-size: 3rem; color: #e53e3e; margin-bottom: 15px; }
                .modal-card h3 { margin: 0 0 10px 0; font-size: 1.3rem; color: #1a202c; }
                .modal-card p { color: #4a5568; font-size: 0.95rem; margin-bottom: 25px; line-height: 1.5; }
                .modal-actions { display: flex; gap: 12px; justify-content: center; }
                .btn-modal-cancel { background: #e2e8f0; color: #2d3748; border: none; padding: 10px 20px; border-radius: 6px; font-weight: 600; cursor: pointer; flex: 1; }
                .btn-modal-confirm { background: #e53e3e; color: #fff; border: none; padding: 10px 20px; border-radius: 6px; font-weight: 600; cursor: pointer; flex: 1; }
            </style>
        </head>
        <body>
            <div class="container">
                <h1>Admin Dashboard</h1>
                <p>Selamat datang, <strong>${req.session.user.name}</strong>.</p>
                
                <div style="display: flex; gap: 12px; margin-bottom: 25px; flex-wrap: wrap;">
                    <a href="/editor/dashboard" style="background:#009639; color:#fff; padding:10px 18px; text-decoration:none; border-radius:6px; font-weight:600;">
                        <i class="fa-solid fa-newspaper" style="margin-right:6px;"></i> Kelola Berita & Artikel
                    </a>
                    <a href="/admin/products/dashboard" style="background:#2b6cb0; color:#fff; padding:10px 18px; text-decoration:none; border-radius:6px; font-weight:600;">
                        <i class="fa-solid fa-boxes-stacked" style="margin-right:6px;"></i> Kelola Produk & Upload
                    </a>
                    <a href="/admin/cms" style="background:#3182ce; color:#fff; padding:10px 18px; text-decoration:none; border-radius:6px; font-weight:600;">
                        <i class="fa-solid fa-pen-to-square" style="margin-right:6px;"></i> Kelola Konten Website (CMS)
                    </a>
                </div>

                <div class="section-box">
                    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 10px;">
                        <h3 style="color: #008744; margin: 0;"><i class="fa-solid fa-users"></i> Kelola User</h3>
                        <button type="button" id="userBulkDeleteBtn" onclick="openUserBulkModal()" style="background:#e53e3e; color:#fff; border:none; padding:7px 14px; border-radius:6px; cursor:pointer; font-weight:600; font-size: 0.9rem; display:none;">
                            <i class="fa-solid fa-trash"></i> Hapus Pilihan (<span id="userSelectedCount">0</span>)
                        </button>
                    </div>

                    <form id="userBulkForm" action="/admin/users/bulk-delete" method="POST"></form>

                    <div class="table-responsive">
                        <table>
                            <thead>
                                <tr>
                                    <th style="width: 40px; text-align: center;"><input type="checkbox" id="selectAllUsers" onclick="toggleSelectAllUsers(this)"></th>
                                    <th>ID</th>
                                    <th>Nama</th>
                                    <th>Email</th>
                                    <th>Role</th>
                                    <th>Status</th>
                                    <th>Aksi</th>
                                </tr>
                            </thead>
                            <tbody>${userRows}</tbody>
                        </table>
                    </div>
                </div>

                <a href="/logout" class="logout-btn">Logout</a>
            </div>

            <div id="customDeleteModal" class="modal-overlay">
                <div class="modal-card">
                    <div class="modal-icon"><i class="fa-solid fa-triangle-exclamation"></i></div>
                    <h3 id="modalTitle">Konfirmasi Hapus</h3>
                    <p id="modalDeleteMessage">Apakah Anda yakin ingin menghapus user ini?</p>
                    <div class="modal-actions">
                        <button type="button" class="btn-modal-cancel" onclick="closeCustomModal()">Batal</button>
                        <button type="button" class="btn-modal-confirm" id="modalConfirmBtn" onclick="executeDeleteAction()">Ya, Hapus</button>
                    </div>
                </div>
            </div>

            <form id="singleDeleteForm" method="POST" style="display: none;"></form>

            <script>
                let deleteType = '';
                let singleUserId = null;

                function toggleSelectAllUsers(source) {
                    const checkboxes = document.querySelectorAll('.user-checkbox');
                    checkboxes.forEach(cb => cb.checked = source.checked);
                    updateUserBulkBtn();
                }

                function updateUserBulkBtn() {
                    const checkedCount = document.querySelectorAll('.user-checkbox:checked').length;
                    const btn = document.getElementById('userBulkDeleteBtn');
                    const countSpan = document.getElementById('userSelectedCount');
                    
                    if (countSpan) countSpan.textContent = checkedCount;
                    if (btn) {
                        btn.style.display = checkedCount > 0 ? 'inline-block' : 'none';
                    }
                }

                function openDeleteUserModal(userId, userName) {
                    deleteType = 'single';
                    singleUserId = userId;
                    document.getElementById('modalTitle').textContent = 'Konfirmasi Hapus User';
                    document.getElementById('modalDeleteMessage').innerHTML = 'Apakah Anda yakin ingin menghapus akun <strong>"' + userName + '"</strong>?';
                    document.getElementById('customDeleteModal').classList.add('active');
                }

                function openUserBulkModal() {
                    deleteType = 'bulk';
                    const count = document.querySelectorAll('.user-checkbox:checked').length;
                    document.getElementById('modalTitle').textContent = 'Konfirmasi Hapus Massal';
                    document.getElementById('modalDeleteMessage').innerHTML = 'Apakah Anda yakin ingin menghapus <strong>' + count + ' user</strong> yang dipilih?';
                    document.getElementById('customDeleteModal').classList.add('active');
                }

                function closeCustomModal() {
                    document.getElementById('customDeleteModal').classList.remove('active');
                }

                function executeDeleteAction() {
                    if (deleteType === 'single') {
                        const form = document.getElementById('singleDeleteForm');
                        form.action = '/admin/delete/' + singleUserId;
                        form.submit();
                    } else if (deleteType === 'bulk') {
                        document.getElementById('userBulkForm').submit();
                    }
                }
                function openEditRoleModal(userId, userName, currentRole) {
                    document.getElementById('editRoleForm').action = '/admin/update-role/' + userId;
                    document.getElementById('editRoleUserName').innerHTML = 'Mengubah role untuk akun: <strong>"' + userName + '"</strong>';
                    document.getElementById('userRoleSelect').value = currentRole;
                    document.getElementById('editRoleModal').classList.add('active');
                }

                function closeEditRoleModal() {
                    document.getElementById('editRoleModal').classList.remove('active');
                }
            </script>
            
            <div id="editRoleModal" class="modal-overlay">
                <div class="modal-card" style="max-width: 400px; text-align: left;">
                    <h3 style="margin-top: 0; color: #008744; display: flex; align-items: center; gap: 8px;">
                        <i class="fa-solid fa-pen-to-square"></i> Ubah Role User
                    </h3>
                    <p id="editRoleUserName" style="color: #4a5568; font-size: 0.95rem; margin-bottom: 15px;"></p>
                    <form id="editRoleForm" method="POST">
                        <div style="margin-bottom: 20px;">
                            <label style="display:block; font-weight:600; margin-bottom:8px; font-size:0.9rem;">Pilih Role:</label>
                            <select id="userRoleSelect" name="role" required style="width: 100%; padding: 10px; border: 1px solid #cbd5e0; border-radius: 6px; box-sizing: border-box; font-size: 0.95rem;">
                                <option value="editor">Editor</option>
                            </select>
                        </div>
                        <div style="display: flex; gap: 10px; justify-content: flex-end;">
                            <button type="button" class="btn-modal-cancel" onclick="closeEditRoleModal()" style="flex: none; padding: 8px 16px;">Batal</button>
                            <button type="submit" style="background: #008744; color: #fff; border: none; padding: 8px 20px; border-radius: 6px; font-weight: 600; cursor: pointer;">Simpan Perubahan</button>
                        </div>
                    </form>
                </div>
            </div>
        </body>
        </html>
    `);
});

app.post('/admin/users/bulk-delete', (req, res) => {
    if (!req.session.user || req.session.user.role !== 'admin') return res.status(403).send('Unauthorized');
    try {
        let { selected_user_ids } = req.body;
        if (!selected_user_ids) {
            return res.status(400).send('Tidak ada user yang dipilih.');
        }

        if (!Array.isArray(selected_user_ids)) {
            selected_user_ids = [selected_user_ids];
        }

        selected_user_ids = selected_user_ids.filter(id => parseInt(id) !== req.session.user.id);

        if (selected_user_ids.length > 0) {
            const placeholders = selected_user_ids.map(() => '?').join(',');
            db.run(`DELETE FROM users WHERE id IN (${placeholders})`, selected_user_ids);
            saveDatabase();
        }

        res.redirect('/admin/dashboard');
    } catch (err) {
        res.status(500).send('Gagal menghapus user secara massal: ' + err.message);
    }
});

app.post('/admin/update-role/:id', (req, res) => {
    if (!req.session.user || req.session.user.role !== 'admin') return res.redirect('/signin');
    const { role } = req.body;
    try {
        db.run(`UPDATE users SET role = ? WHERE id = ?`, [role, req.params.id]);
        saveDatabase();
        res.redirect('/admin/dashboard');
    } catch (err) {
        res.status(500).send('Gagal memperbarui role: ' + err.message);
    }
});

app.get('/admin/update-role/:id', (req, res) => res.redirect('/admin/dashboard'));

app.post('/admin/approve/:id', (req, res) => {
    if (!req.session.user || req.session.user.role !== 'admin') return res.status(403).send('Unauthorized');
    try {
        db.run(`UPDATE users SET status = 'active' WHERE id = ?`, [req.params.id]);
        saveDatabase();
        res.redirect('/admin/dashboard');
    } catch (err) {
        res.status(500).send('Gagal menyetujui akun: ' + err.message);
    }
});

app.post('/admin/delete/:id', (req, res) => {
    if (!req.session.user || req.session.user.role !== 'admin') return res.status(403).send('Unauthorized');
    if (req.session.user.id === parseInt(req.params.id)) {
        return res.status(400).send('Anda tidak dapat menghapus akun Anda sendiri.');
    }
    try {
        db.run(`DELETE FROM users WHERE id = ?`, [req.params.id]);
        db.run(`UPDATE sqlite_sequence SET seq = (SELECT COALESCE(MAX(id), 0) FROM users) WHERE name = 'users'`);
        saveDatabase();
        res.redirect('/admin/dashboard');
    } catch (err) {
        res.status(500).send('Gagal menghapus akun: ' + err.message);
    }
});

// ==========================================
// KELOLA PRODUK DASHBOARD
// ==========================================
app.get('/admin/products/dashboard', (req, res) => {
    if (!req.session.user || req.session.user.role !== 'admin') return res.redirect('/signin');

    const segments = [
        "Personal Care, Cosmetic & Fragrance",
        "Pharmaceutical & Nutraceutical",
        "Industrial - Homecare & I&I",
        "Industrial - Feedmill & Animal Health",
        "Industrial - Processing Chemicals",
    ];

    res.send(`
        <!DOCTYPE html>
        <html lang="id">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Kelola Produk - PT Tritunggal Arthamakmur</title>
            <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
            <link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600;700&display=swap" rel="stylesheet">
            <style>
                body { font-family: 'Open Sans', sans-serif; background: #f4f6f9; margin: 0; padding: 40px; color: #333; box-sizing: border-box; }
                .container { max-width: 900px; margin: 0 auto; background: #fff; padding: 35px; border-radius: 12px; box-shadow: 0 4px 15px rgba(0,0,0,0.08); }
                h1 { color: #009639; margin-top: 0; font-size: 1.8rem; display: flex; align-items: center; gap: 10px; }
                .section-box { background: #fff; padding: 25px; border-radius: 10px; box-shadow: 0 4px 15px rgba(0,0,0,0.05); border: 1px solid #e2e8f0; }
                .btn-back { display: inline-block; background: #718096; color: #fff; padding: 9px 18px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 0.9rem; margin-bottom: 20px; }
                .btn-back:hover { background: #4a5568; }
                .segment-btn { display: flex; align-items: center; justify-content: space-between; background: #f8f9fa; border: 1px solid #cbd5e0; padding: 15px 20px; border-radius: 8px; text-decoration: none; color: #2d3748; font-weight: 600; font-size: 1.05rem; transition: all 0.2s; margin-bottom: 12px; }
                .segment-btn:hover { background: #008744; color: #fff; border-color: #008744; transform: translateY(-2px); box-shadow: 0 4px 10px rgba(0,0,0,0.08); }
                .segment-btn:hover i { color: #fff !important; }
            </style>
        </head>
        <body>
            <div class="container">
                <a href="/admin/dashboard" class="btn-back"><i class="fa-solid fa-arrow-left"></i> Kembali ke Admin Dashboard</a>
                <h1><i class="fa-solid fa-boxes-stacked"></i> Kelola Produk & Unggahan</h1>
                <p>Silakan lakukan unggah data atau pilih segmen di bawah untuk mengelola produk per segmen.</p>

                <div style="display: grid; grid-template-columns: 1fr; gap: 20px; margin-top: 25px;">
                    <div class="section-box" style="margin-top: 0;">
                        <h3 style="color: #008744; margin-top: 0;"><i class="fa-solid fa-file-excel"></i> Upload Excel / CSV</h3>
                        <form action="/admin/products/upload-by-segment" method="POST" enctype="multipart/form-data" style="margin-top: 15px;">
                            <div style="margin-bottom: 12px;">
                                <label style="display:block; font-weight:600; margin-bottom:5px; font-size:0.9rem;">Segmen Default:</label>
                                <select name="segment" required style="width: 100%; padding: 8px; border: 1px solid #cbd5e0; border-radius: 6px; box-sizing: border-box;">
                                    ${segments.map(s => `<option value="${s}">${s}</option>`).join('')}
                                </select>
                            </div>
                            <div style="margin-bottom: 12px;">
                                <label style="display:block; font-weight:600; margin-bottom:5px; font-size:0.9rem;">File Excel:</label>
                                <input type="file" name="product_file" accept=".xlsx, .xls, .csv" required style="padding: 6px; background: #f8f9fa; border: 1px dashed #cbd5e0; border-radius: 6px; width: 100%; box-sizing: border-box;">
                            </div>
<div style="display: flex; gap: 10px; flex-wrap: wrap;">
    <button type="submit" style="background: #008744; color: #fff; border: none; padding: 9px 16px; font-weight: 600; border-radius: 6px; cursor: pointer; font-size: 0.9rem;">
        <i class="fa-solid fa-upload"></i> Upload Produk
    </button>
    <a href="/admin/products/export" style="background: #2b6cb0; color: #fff; text-decoration: none; padding: 9px 16px; font-weight: 600; border-radius: 6px; font-size: 0.9rem; display: inline-flex; align-items: center; gap: 6px;">
        <i class="fa-solid fa-file-export"></i> Export Semua Produk (.xlsx)
    </a>
</div>
                        </form>
                    </div>
                </div>

                <div class="section-box" style="margin-top: 25px;">
                    <h3 style="color: #2d3748; margin-top: 0; margin-bottom: 15px;"><i class="fa-solid fa-layer-group"></i> Pilih Segmen Produk</h3>
                    <div>
                        ${segments.map(seg => `
                            <a href="/admin/products/segment/${encodeURIComponent(seg)}" class="segment-btn">
                                <span><i class="fa-solid fa-folder-open" style="color: #008744; margin-right: 10px;"></i> ${seg}</span>
                                <i class="fa-solid fa-chevron-right" style="color: #a0aec0; font-size: 0.9rem;"></i>
                            </a>
                        `).join('')}
                    </div>
                </div>
            </div>
        </body>
        </html>
    `);
});

// ==========================================
// HALAMAN DETAIL SEGMEN
// ==========================================
app.get('/admin/products/segment/:segmentName', (req, res) => {
    if (!req.session.user || req.session.user.role !== 'admin') return res.redirect('/signin');

    const seg = decodeURIComponent(req.params.segmentName);
    const segIdSafe = seg.toLowerCase().replace(/[^a-z0-9]/g, '-');

    let prodStmt = db.prepare(`SELECT id, segment, principal, product_name, inci_name, description, function, application FROM products WHERE segment = ? ORDER BY principal, id DESC`);
    prodStmt.bind([seg]);
    let segProducts = [];
    while (prodStmt.step()) {
        segProducts.push(prodStmt.getAsObject());
    }
    prodStmt.free();

    const segments = [
        "Personal Care, Cosmetic & Fragrance",
        "Pharmaceutical & Nutraceutical",
        "Industrial - Homecare & I&I",
        "Industrial - Feedmill & Animal Health",
        "Industrial - Processing Chemicals",
    ];

let rowsHTML = segProducts.length > 0 ? segProducts.map(p => `
        <tr>
            <td style="text-align: center;"><input type="checkbox" name="selected_ids" value="${p.id}" class="product-checkbox-${segIdSafe}" onchange="updateBulkBtn('${segIdSafe}')"></td>
            <td><strong>${p.principal || '-'}</strong></td>
            <td>${p.product_name}</td>
            <td>${p.inci_name || '-'}</td>
            <td style="text-align: center;">
                <button type="button" onclick='openEditProductModal(
                    ${p.id},
                    ${JSON.stringify(p.principal || '')},
                    ${JSON.stringify(p.product_name || '')},
                    ${JSON.stringify(p.inci_name || '')},
                    ${JSON.stringify(p.segment || '')},
                    ${JSON.stringify(p.description || '')},
                    ${JSON.stringify(p.function || '')},
                    ${JSON.stringify(p.application || '')}
                )' style="background:#3182ce; color:#fff; border:none; padding:6px 12px; border-radius:6px; cursor:pointer; font-weight:600; font-size:0.85rem; margin-right:4px;">
                    <i class="fa-solid fa-pen-to-square"></i> Edit
                </button>
                <button type="button" onclick='openSingleDeleteModal(${p.id}, ${JSON.stringify(p.product_name || '')})' style="background:#e53e3e; color:#fff; border:none; padding:6px 12px; border-radius:6px; cursor:pointer; font-weight:600; font-size:0.85rem;">
                    <i class="fa-solid fa-trash"></i> Hapus
                </button>
            </td>
        </tr>
    `).join('') : `<tr><td colspan="5" style="text-align:center; padding: 25px; color: #718096; font-style: italic;">Belum ada produk pada segmen ini.</td></tr>`;

    res.send(`
        <!DOCTYPE html>
        <html lang="id">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Segmen: ${seg} - PT Tritunggal Arthamakmur</title>
            <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
            <link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600;700&display=swap" rel="stylesheet">
            <style>
                body { font-family: 'Open Sans', sans-serif; background: #f4f6f9; margin: 0; padding: 40px; color: #333; box-sizing: border-box; }
                .container { max-width: 1100px; margin: 0 auto; background: #fff; padding: 30px; border-radius: 10px; box-shadow: 0 4px 15px rgba(0,0,0,0.08); }
                h1 { color: #008744; margin-top: 0; font-size: 1.6rem; display: flex; align-items: center; gap: 10px; }
                .section-box { background: #fff; padding: 25px; border-radius: 10px; box-shadow: 0 4px 15px rgba(0,0,0,0.05); border: 1px solid #e2e8f0; margin-top: 25px; }
                .table-responsive { width: 100%; overflow-x: auto; margin-top: 12px; }
                table { width: 100%; border-collapse: collapse; white-space: nowrap; }
                th, td { padding: 10px 12px; border: 1px solid #e2e8f0; text-align: left; font-size: 0.95rem; }
                th { background-color: #f8f9fa; color: #2d3748; }
                .btn-back { display: inline-block; background: #718096; color: #fff; padding: 9px 18px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 0.9rem; margin-bottom: 20px; }
                .btn-back:hover { background: #4a5568; }
                
                .modal-overlay { display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0, 0, 0, 0.5); justify-content: center; align-items: center; z-index: 1000; }
                .modal-overlay.active { display: flex; }
                .modal-card { background: #fff; width: 100%; max-width: 420px; padding: 30px; border-radius: 12px; text-align: center; box-shadow: 0 10px 25px rgba(0,0,0,0.15); box-sizing: border-box; }
                .modal-icon { font-size: 3rem; color: #e53e3e; margin-bottom: 15px; }
                .modal-card h3 { margin: 0 0 10px 0; font-size: 1.3rem; color: #1a202c; }
                .modal-card p { color: #4a5568; font-size: 0.95rem; margin-bottom: 25px; line-height: 1.5; }
                .modal-actions { display: flex; gap: 12px; justify-content: center; }
                .btn-modal-cancel { background: #e2e8f0; color: #2d3748; border: none; padding: 10px 20px; border-radius: 6px; font-weight: 600; cursor: pointer; flex: 1; }
                .btn-modal-confirm { background: #e53e3e; color: #fff; border: none; padding: 10px 20px; border-radius: 6px; font-weight: 600; cursor: pointer; flex: 1; }
            </style>
        </head>
        <body>
            <div class="container">
                <a href="/admin/products/dashboard" class="btn-back"><i class="fa-solid fa-arrow-left"></i> Kembali ke Menu Kelola Produk</a>
                <h1><i class="fa-solid fa-layer-group"></i> Segmen: ${seg}</h1>
                <p>Kelola daftar produk untuk segmen ini:</p>

                <div class="section-box">
                    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 10px;">
                        <h3 style="color: #2d3748; margin: 0; display: flex; align-items: center; gap: 8px;">
                            <i class="fa-solid fa-boxes-stacked"></i> Daftar Produk (${segProducts.length})
                        </h3>
                        <div style="display: flex; gap: 8px; align-items: center; margin-left: auto;">
                            ${segProducts.length > 0 ? `
                                <a href="/admin/products/export?segment=${encodeURIComponent(seg)}" style="background:#2b6cb0; color:#fff; text-decoration:none; padding:7px 14px; border-radius:6px; font-weight:600; font-size: 0.9rem; display: inline-flex; align-items: center; gap: 6px;">
                                    <i class="fa-solid fa-file-excel"></i> Export Excel
                                </a>
                                <button type="button" id="bulkBtn-${segIdSafe}" onclick="openBulkDeleteModal('${segIdSafe}')" style="background:#e53e3e; color:#fff; border:none; padding:7px 14px; border-radius:6px; cursor:pointer; font-weight:600; font-size: 0.9rem; display:none;">
                                    <i class="fa-solid fa-trash"></i> Hapus Pilihan (<span id="count-${segIdSafe}">0</span>)
                                </button>
                            ` : ''}
                        </div>
                    </div>

                    <form id="bulkDeleteForm" action="/admin/products/bulk-delete" method="POST">
                        <div class="table-responsive">
                            <table>
                                <thead>
                                    <tr>
                                        <th style="width: 40px; text-align: center;">
                                            ${segProducts.length > 0 ? `<input type="checkbox" id="selectAll-${segIdSafe}" onclick="toggleSelectAll('${segIdSafe}', this)">` : ''}
                                        </th>
                                        <th>Principal</th>
                                        <th>Nama Produk</th>
                                        <th>INCI Name</th>
                                        <th style="text-align: center; width: 140px;">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${rowsHTML}
                                </tbody>
                            </table>
                        </div>
                    </form>
                </div>
            </div>

            <div id="customDeleteModal" class="modal-overlay">
                <div class="modal-card">
                    <div class="modal-icon"><i class="fa-solid fa-triangle-exclamation"></i></div>
                    <h3 id="modalTitle">Konfirmasi Hapus</h3>
                    <p id="modalDeleteMessage">Apakah Anda yakin ingin menghapus item ini?</p>
                    <div class="modal-actions">
                        <button type="button" class="btn-modal-cancel" onclick="closeCustomModal()">Batal</button>
                        <button type="button" class="btn-modal-confirm" id="modalConfirmBtn" onclick="executeDelete()">Ya, Hapus</button>
                    </div>
                </div>
            </div>

            <div id="editProductModal" class="modal-overlay">
                <div class="modal-card" style="max-width: 480px; text-align: left;">
                    <h3 style="margin-top: 0; color: #008744; display: flex; align-items: center; gap: 8px;">
                        <i class="fa-solid fa-pen-to-square"></i> Edit Data Produk
                    </h3>
                    <form id="editProductForm" method="POST">
                        <div style="margin-bottom: 12px;">
                            <label style="display:block; font-weight:600; margin-bottom:5px; font-size:0.9rem;">Segmen:</label>
                            <select id="editProductSegment" name="segment" required style="width: 100%; padding: 8px; border: 1px solid #cbd5e0; border-radius: 6px; box-sizing: border-box;">
                                ${segments.map(s => `<option value="${s}">${s}</option>`).join('')}
                            </select>
                        </div>
                        <div style="margin-bottom: 12px;">
                            <label style="display:block; font-weight:600; margin-bottom:5px; font-size:0.9rem;">Principal:</label>
                            <input type="text" id="editProductPrincipal" name="principal" placeholder="Principal" style="width: 100%; padding: 8px; border: 1px solid #cbd5e0; border-radius: 6px; box-sizing: border-box;">
                        </div>
                        <div style="margin-bottom: 12px;">
                            <label style="display:block; font-weight:600; margin-bottom:5px; font-size:0.9rem;">Nama Produk:</label>
                            <input type="text" id="editProductName" name="product_name" required placeholder="Nama Produk" style="width: 100%; padding: 8px; border: 1px solid #cbd5e0; border-radius: 6px; box-sizing: border-box;">
                        </div>
                        <div style="margin-bottom: 20px;">
                            <label style="display:block; font-weight:600; margin-bottom:5px; font-size:0.9rem;">INCI Name:</label>
                            <input type="text" id="editProductInci" name="inci_name" placeholder="INCI Name" style="width: 100%; padding: 8px; border: 1px solid #cbd5e0; border-radius: 6px; box-sizing: border-box;">
                        </div>
                        <div style="margin-bottom: 12px;">
    <label style="display:block; font-weight:600; margin-bottom:5px; font-size:0.9rem;">Description:</label>
    <textarea id="editProductDescription" name="description" rows="3" placeholder="Description" style="width: 100%; padding: 8px; border: 1px solid #cbd5e0; border-radius: 6px; box-sizing: border-box; font-family: inherit;"></textarea>
</div>
<div style="margin-bottom: 12px;">
    <label style="display:block; font-weight:600; margin-bottom:5px; font-size:0.9rem;">Function:</label>
    <input type="text" id="editProductFunction" name="function" placeholder="Function" style="width: 100%; padding: 8px; border: 1px solid #cbd5e0; border-radius: 6px; box-sizing: border-box;">
</div>
<div style="margin-bottom: 20px;">
    <label style="display:block; font-weight:600; margin-bottom:5px; font-size:0.9rem;">Application:</label>
    <input type="text" id="editProductApplication" name="application" placeholder="Application" style="width: 100%; padding: 8px; border: 1px solid #cbd5e0; border-radius: 6px; box-sizing: border-box;">
</div>
                        <div style="display: flex; gap: 10px; justify-content: flex-end;">
                            <button type="button" class="btn-modal-cancel" onclick="closeEditProductModal()" style="flex: none; padding: 8px 16px;">Batal</button>
                            <button type="submit" style="background: #008744; color: #fff; border: none; padding: 8px 20px; border-radius: 6px; font-weight: 600; cursor: pointer;">Simpan Perubahan</button>
                        </div>
                    </form>
                </div>
            </div>

            <form id="singleDeleteForm" method="POST" style="display: none;"></form>

            <script>
                let deleteActionType = '';
                let targetId = null;
                let activeSegId = null;

                function toggleSelectAll(segId, source) {
                    const checkboxes = document.querySelectorAll('.product-checkbox-' + segId);
                    checkboxes.forEach(cb => cb.checked = source.checked);
                    updateBulkBtn(segId);
                }

                function updateBulkBtn(segId) {
                    const checkedCount = document.querySelectorAll('.product-checkbox-' + segId + ':checked').length;
                    const btn = document.getElementById('bulkBtn-' + segId);
                    const countSpan = document.getElementById('count-' + segId);
                    
                    if (countSpan) countSpan.textContent = checkedCount;
                    if (btn) {
                        btn.style.display = checkedCount > 0 ? 'inline-block' : 'none';
                    }
                }

                function openSingleDeleteModal(id, productName) {
                    deleteActionType = 'single';
                    targetId = id;
                    document.getElementById('modalTitle').textContent = 'Konfirmasi Hapus Produk';
                    document.getElementById('modalDeleteMessage').innerHTML = 'Apakah Anda yakin ingin menghapus produk <strong>"' + productName + '"</strong>?';
                    document.getElementById('customDeleteModal').classList.add('active');
                }

                function openBulkDeleteModal(segId) {
                    deleteActionType = 'bulk';
                    activeSegId = segId;
                    const count = document.querySelectorAll('.product-checkbox-' + segId + ':checked').length;
                    document.getElementById('modalTitle').textContent = 'Konfirmasi Hapus Massal';
                    document.getElementById('modalDeleteMessage').innerHTML = 'Apakah Anda yakin ingin menghapus <strong>' + count + ' produk</strong> yang dipilih pada segmen ini?';
                    document.getElementById('customDeleteModal').classList.add('active');
                }

                function closeCustomModal() {
                    document.getElementById('customDeleteModal').classList.remove('active');
                }

                function executeDelete() {
                    const form = document.getElementById('singleDeleteForm');
                    if (deleteActionType === 'single') {
                        form.action = '/admin/products/delete/' + targetId;
                        form.submit();
                    } else if (deleteActionType === 'bulk') {
                        document.getElementById('bulkDeleteForm').submit();
                    }
                }

function openEditProductModal(id, principal, productName, inciName, segment, description, func, application) {
    document.getElementById('editProductForm').action = '/admin/products/edit/' + id;
    document.getElementById('editProductPrincipal').value = principal;
    document.getElementById('editProductName').value = productName;
    document.getElementById('editProductInci').value = inciName;
    document.getElementById('editProductSegment').value = segment;
    document.getElementById('editProductDescription').value = description;
    document.getElementById('editProductFunction').value = func;
    document.getElementById('editProductApplication').value = application;
    document.getElementById('editProductModal').classList.add('active');
}

                function closeEditProductModal() {
                    document.getElementById('editProductModal').classList.remove('active');
                }
            </script>
        </body>
        </html>
    `);
});

app.post('/admin/products/edit/:id', (req, res) => {
    if (!isEditorOrAdmin(req)) return res.status(403).send('Unauthorized');
    const productId = req.params.id;
    const { segment, principal, product_name, inci_name, description, application } = req.body;
    const func = req.body.function;

    try {
        db.run(
            `UPDATE products SET segment = ?, principal = ?, product_name = ?, inci_name = ?, description = ?, function = ?, application = ? WHERE id = ?`,
            [segment, principal, product_name, inci_name, description || '', func || '', application || '', productId]
        );
        saveDatabase();
        res.redirect('/admin/products/dashboard');
    } catch (err) {
        res.status(500).send('Gagal memperbarui data produk: ' + err.message);
    }
});

app.post('/admin/products/delete/:id', (req, res) => {
    if (!isEditorOrAdmin(req)) return res.status(403).send('Unauthorized');
    try {
        db.run(`DELETE FROM products WHERE id = ?`, [req.params.id]);
        saveDatabase();
        res.redirect('/admin/products/dashboard');
    } catch (err) {
        res.status(500).send('Gagal menghapus produk: ' + err.message);
    }
});

app.post('/admin/products/bulk-delete', (req, res) => {
    if (!isEditorOrAdmin(req)) return res.status(403).send('Unauthorized');
    try {
        let { selected_ids } = req.body;
        if (!selected_ids) {
            return res.status(400).send('Tidak ada produk yang dipilih.');
        }

        if (!Array.isArray(selected_ids)) {
            selected_ids = [selected_ids];
        }

        const placeholders = selected_ids.map(() => '?').join(',');
        db.run(`DELETE FROM products WHERE id IN (${placeholders})`, selected_ids);
        saveDatabase();

        res.redirect('/admin/products/dashboard');
    } catch (err) {
        res.status(500).send('Gagal menghapus produk massal: ' + err.message);
    }
});

// ==========================================
// ADMIN CMS MANAGEMENT ENDPOINTS (Lengkap Segmen 1 - 5 & Translations)
// ==========================================
app.get('/admin/cms', (req, res) => {
    if (!req.session.user || req.session.user.role !== 'admin') return res.redirect('/signin');

    const settingsRes = db.exec(`SELECT * FROM site_settings`);
    let settings = {};
    if (settingsRes.length > 0) {
        settingsRes[0].values.forEach(row => { settings[row[0]] = row[1]; });
    }

    const partnerRes = db.exec(`SELECT * FROM partners ORDER BY id DESC`);
    let partners = [];
    if (partnerRes.length > 0) {
        const cols = partnerRes[0].columns;
        partners = partnerRes[0].values.map(row => {
            let obj = {}; cols.forEach((c, i) => obj[c] = row[i]); return obj;
        });
    }

    // Ambil data translations dari database
    const transRes = db.exec(`SELECT * FROM translations ORDER BY id ASC`);
    let transList = [];
    if (transRes.length > 0) {
        const cols = transRes[0].columns;
        transList = transRes[0].values.map(row => {
            let obj = {}; cols.forEach((c, i) => obj[c] = row[i]); return obj;
        });
    }

    let transRows = transList.map(tr => `
        <tr>
            <td><code>${tr.translation_key}</code></td>
            <td><input type="text" name="en_${tr.translation_key}" value="${tr.en_text.replace(/"/g, '&quot;')}" style="width:100%; padding:6px; box-sizing:border-box;"></td>
            <td><input type="text" name="id_${tr.translation_key}" value="${tr.id_text.replace(/"/g, '&quot;')}" style="width:100%; padding:6px; box-sizing:border-box;"></td>
        </tr>
    `).join('');

let partnerRows = partners.map(p => `
    <tr>
        <td style="text-align: center;"><img src="${p.logo_url}" style="height: 35px; object-fit: contain;"></td>
        <td><strong>${p.name}</strong></td>
        <td><a href="${p.website_url || '#'}" target="_blank">${p.website_url || '-'}</a></td>
        <td style="text-align: center;">
            <button type="button" 
                    onclick="openEditPartnerModal(${p.id}, '${p.name.replace(/'/g, "\\'")}', '${(p.website_url || '').replace(/'/g, "\\'")}', '${p.logo_url}')" 
                    style="background:#3182ce; color:#fff; border:none; padding:6px 12px; border-radius:4px; cursor:pointer; font-weight:600; margin-right:5px;">
                Edit
            </button>
            <button type="button" 
                    onclick="openDeletePartnerModal(${p.id}, '${p.name.replace(/'/g, "\\'")}')" 
                    style="background:#e53e3e; color:#fff; border:none; padding:6px 12px; border-radius:4px; cursor:pointer; font-weight:600;">
                Hapus
            </button>
        </td>
    </tr>
`).join('');

    res.send(`
        <!DOCTYPE html>
        <html lang="id">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Admin CMS Management - PT Tritunggal Arthamakmur</title>
            <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
            <link href="https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600;700&display=swap" rel="stylesheet">
            <style>
                body { font-family: 'Open Sans', sans-serif; background: #f4f6f9; margin: 0; padding: 40px; color: #333; box-sizing: border-box; }
                .container { max-width: 1000px; margin: 0 auto; }
                .header-bar { 
                    display: flex; 
                    justify-content: space-between; 
                    align-items: center; 
                    margin-bottom: 30px; 
                    background: #fff; 
                    padding: 20px 25px; 
                    border-radius: 10px; 
                    box-shadow: 0 4px 15px rgba(0,0,0,0.05); 
                    gap: 15px; 
                    flex-wrap: wrap; 
                }
                .header-title-wrapper { 
                    display: flex; 
                    align-items: center; 
                    gap: 12px; 
                    min-width: 0; 
                    flex: 1; 
                    flex-wrap: wrap;
                }
                .header-bar h1 { 
                    color: #008744; 
                    margin: 0; 
                    font-size: 1.35rem; 
                    font-weight: 700; 
                }
                .header-bar i.fa-pen-to-square { font-size: 1.5rem; color: #008744; flex-shrink: 0; }
                .btn-back { background: #718096; color: #fff; padding: 9px 16px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 0.9rem; white-space: nowrap; flex-shrink: 0; transition: background 0.2s; }
                .btn-back:hover { background: #4a5568; }
                .section-card { 
                    background: #fff; 
                    padding: 30px; 
                    border-radius: 10px; 
                    margin-bottom: 30px; 
                    box-shadow: 0 4px 15px rgba(0,0,0,0.05); 
                    box-sizing: border-box; 
                    width: 100%;
                    overflow: hidden;
                }
                .section-card h2 { color: #1a202c; border-bottom: 2px solid #e2e8f0; padding-bottom: 10px; margin-top: 0; margin-bottom: 20px; font-size: 1.3rem; display: flex; align-items: center; gap: 10px; }
                .section-card h2 i { color: #008744; }

                .modal-card { background: #fff; width: 100%; max-width: 420px; padding: 30px; border-radius: 12px; text-align: center; box-shadow: 0 10px 25px rgba(0,0,0,0.15); box-sizing: border-box; }
.modal-icon { font-size: 3rem; color: #e53e3e; margin-bottom: 15px; }
.modal-card h3 { margin: 0 0 10px 0; font-size: 1.3rem; color: #1a202c; }
.modal-card p { color: #4a5568; font-size: 0.95rem; margin-bottom: 25px; line-height: 1.5; }
.modal-actions { display: flex; gap: 12px; justify-content: center; }
.btn-modal-cancel { background: #e2e8f0; color: #2d3748; border: none; padding: 10px 20px; border-radius: 6px; font-weight: 600; cursor: pointer; flex: 1; }
.btn-modal-confirm { background: #e53e3e; color: #fff; border: none; padding: 10px 20px; border-radius: 6px; font-weight: 600; cursor: pointer; flex: 1; }
                
                .form-grid { 
                    display: grid; 
                    grid-template-columns: repeat(2, minmax(0, 1fr)); 
                    gap: 20px; 
                }
                .form-group { 
                    margin-bottom: 18px; 
                    min-width: 0; 
                }
                .form-group.full-width { grid-column: 1 / -1; }
                
                label { display: block; font-weight: 600; margin-bottom: 6px; color: #2d3748; font-size: 0.95rem; }
                input[type="text"], input[type="url"], textarea { width: 100%; padding: 10px 14px; border: 1px solid #cbd5e0; border-radius: 6px; box-sizing: border-box; font-family: inherit; font-size: 0.95rem; }
                input[type="file"] { display: block; width: 100%; padding: 8px; background: #f8f9fa; border: 1px dashed #cbd5e0; border-radius: 6px; cursor: pointer; box-sizing: border-box; }
                textarea { height: 90px; resize: vertical; }
                .btn-save { background: #008744; color: #fff; border: none; padding: 12px 28px; font-weight: 700; border-radius: 6px; cursor: pointer; font-size: 1rem; }
                .btn-save:hover { background: #006b35; }
                .table-responsive { width: 100%; overflow-x: auto; margin-top: 15px; }
                table { width: 100%; border-collapse: collapse; white-space: nowrap; }
                th, td { border: 1px solid #e2e8f0; padding: 12px; text-align: left; font-size: 0.95rem; }
                th { background-color: #f8f9fa; }
                .preview-img { max-height: 40px; margin-top: 8px; border: 1px solid #cbd5e0; padding: 4px; border-radius: 4px; background: #f7fafc; max-width: 100%; object-fit: contain; }
                .modal-overlay { display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); justify-content: center; align-items: center; z-index: 1000; padding: 15px; box-sizing: border-box; }
                .modal-overlay.active { display: flex; }
                .modal-box { background: #fff; width: 100%; max-width: 500px; padding: 25px; border-radius: 8px; box-sizing: border-box; }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header-bar">
                    <div class="header-title-wrapper">
                        <i class="fa-solid fa-pen-to-square"></i>
                        <h1>Kelola Konten Website (CMS)</h1>
                    </div>
                    <a href="/admin/dashboard" class="btn-back">&larr; Kembali ke Dashboard</a>
                </div>

                <form action="/admin/settings/update" method="POST" enctype="multipart/form-data">
                    
                    <div class="section-card">
                        <h2><i class="fa-solid fa-compass"></i> Bagian 1: Navbar & Logo Header</h2>
                        <div class="form-grid">
                            <div class="form-group">
                                <label>Logo Utama Awal</label>
                                <input type="file" name="logo_white_file" accept="image/*">
                                ${settings.logo_white ? `<img src="${settings.logo_white}" class="preview-img" style="background:#333;">` : ''}
                            </div>
                            <div class="form-group">
                                <label>Logo Setelah Scrolled</label>
                                <input type="file" name="logo_dark_file" accept="image/*">
                                ${settings.logo_dark ? `<img src="${settings.logo_dark}" class="preview-img">` : ''}
                            </div>
                        </div>
                    </div>

                    <div class="section-card">
                        <h2><i class="fa-solid fa-window-maximize"></i> Bagian 2: Body & Konten Halaman Utama</h2>
                       <!-- <div class="form-group">
                            <label>Judul Awal (Homepage)</label>
                            <textarea name="hero_title" rows="3">${settings.hero_title || ''}</textarea>
                        </div> -->
                        <div class="form-grid">
                            <div class="form-group">
                                <label>Judul Section (Homepage)</label>
                                <input type="text" name="who_we_are_title" value="${settings.who_we_are_title || 'Who We Are'}">
                            </div>
                            <div class="form-group full-width">
                                <label>Deskripsi Section (Homepage)</label>
                                <textarea name="who_we_are_text" rows="4">${settings.who_we_are_text || ''}</textarea>
                            </div>
                        </div>
                        <div class="form-grid" style="margin-top: 15px;">
                            <div class="form-group full-width">
                                <label>Judul Banner Bawah (Homepage)</label>
                                <input type="text" name="cta_title" value="${settings.cta_title || ''}">
                            </div>
                            <div class="form-group full-width">
                                <label>Teks Deskripsi Banner Bawah (Homepage)</label>
                                <textarea name="cta_text" rows="2">${settings.cta_text || ''}</textarea>
                            </div>
                            <div class="form-group full-width">
                                    <label>Teks Deskripsi Hero About Us</label>
                                    <textarea name="about_hero_text" rows="3">${settings.about_hero_text || ''}</textarea>
                            </div>
                            <div class="form-group full-width">
                                    <label>Teks Intro / Deskripsi Halaman News (Area Putih)</label>
                                    <textarea name="news_hero_text" rows="3">${settings.news_hero_text || ''}</textarea>
                            </div>
                            <div class="form-group full-width">
                                    <label>Teks Deskripsi / Subtitle Bawah "Let us know what you need"</label>
                                    <textarea name="contact_subtext" rows="2">${settings.contact_subtext || ''}</textarea>
                            </div>
                        </div>
                        
                        <div class="section-card" style="margin-top: 25px;">
                            <h2><i class="fa-solid fa-images"></i> Bagian Beranda: Slider Background Hero (5 Gambar)</h2>
                            <div class="form-grid">
                                <div class="form-group">
                                    <label>Slider Background 1</label>
                                    <input type="file" name="hero_bg_file_1" accept="image/*">
                                    ${settings.hero_bg_image_1 ? `<img src="${settings.hero_bg_image_1}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group">
                                    <label>Slider Background 2</label>
                                    <input type="file" name="hero_bg_file_2" accept="image/*">
                                    ${settings.hero_bg_image_2 ? `<img src="${settings.hero_bg_image_2}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group">
                                    <label>Slider Background 3</label>
                                    <input type="file" name="hero_bg_file_3" accept="image/*">
                                    ${settings.hero_bg_image_3 ? `<img src="${settings.hero_bg_image_3}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group">
                                    <label>Slider Background 4</label>
                                    <input type="file" name="hero_bg_file_4" accept="image/*">
                                    ${settings.hero_bg_image_4 ? `<img src="${settings.hero_bg_image_4}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group full-width">
                                    <label>Slider Background 5</label>
                                    <input type="file" name="hero_bg_file_5" accept="image/*">
                                    ${settings.hero_bg_image_5 ? `<img src="${settings.hero_bg_image_5}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                            </div>
                        </div>

                        <div class="form-group full-width">
                            <label>Gambar Banner Bawah (Homepage)</label>
                            <input type="file" name="cta_bg_file" accept="image/*">
                            ${settings.cta_bg_image ? `<img src="${settings.cta_bg_image}" class="preview-img" style="max-height: 80px;">` : ''}
                        </div>
                        <div class="form-group">
                            <label>Gambar Latar Belakang (Contact Us)</label>
                            <input type="file" name="contact_bg_file" accept="image/*">
                            ${settings.contact_bg_image ? `<img src="${settings.contact_bg_image}" class="preview-img" style="max-height: 80px;">` : ''}
                        </div>
                        <div class="form-group">
                            <label>Gambar Latar Belakang (News)</label>
                            <input type="file" name="news_bg_file" accept="image/*">
                            ${settings.news_bg_image ? `<img src="${settings.news_bg_image}" class="preview-img" style="max-height: 80px;">` : ''}
                        </div>
                        <div class="form-group full-width">
                            <label>Gambar Banner Bawah (Newsletter)</label>
                            <input type="file" name="newsletter_bg_file" accept="image/*">
                            ${settings.newsletter_bg_image ? `<img src="${settings.newsletter_bg_image}" class="preview-img" style="max-height: 80px;">` : ''}
                        </div>

                        <div class="section-card">
    <h2><i class="fa-solid fa-pen-to-square"></i> Kelola Judul Hero Halaman</h2>
    <div class="form-grid">
        <div class="form-group">
            <label>Judul Hero About Us</label>
            <input type="text" name="about_hero_title" value="${settings.about_hero_title || 'About Us'}">
        </div>
        <div class="form-group">
            <label>Judul Hero Contact Us</label>
            <input type="text" name="contact_hero_title" value="${settings.contact_hero_title || 'Contact Us'}">
        </div>
        <div class="form-group">
            <label>Judul Hero News</label>
            <input type="text" name="news_hero_title" value="${settings.news_hero_title || 'News'}">
        </div>
    </div>
</div>

                        <div class="section-card">
                            <h2><i class="fa-solid fa-address-card"></i> Kelola Halaman About Us (Banner & 4 Tab Gambar)</h2>
                            <div class="form-grid">
                                <div class="form-group full-width">
                                    <label>Banner Background (Hero About Us)</label>
                                    <input type="file" name="about_bg_file" accept="image/*">
                                    ${settings.about_bg_image ? `<img src="${settings.about_bg_image}" class="preview-img" style="max-height: 80px;">` : ''}
                                </div>
                                <div class="form-group">
                                    <label>Gambar Tab 1: About Us</label>
                                    <input type="file" name="about_tab_file_1" accept="image/*">
                                    ${settings.about_tab_img_1 ? `<img src="${settings.about_tab_img_1}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group">
                                    <label>Gambar Tab 2: Historical Highlights</label>
                                    <input type="file" name="about_tab_file_2" accept="image/*">
                                    ${settings.about_tab_img_2 ? `<img src="${settings.about_tab_img_2}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group">
                                    <label>Gambar Tab 3: Vision & Mission</label>
                                    <input type="file" name="about_tab_file_3" accept="image/*">
                                    ${settings.about_tab_img_3 ? `<img src="${settings.about_tab_img_3}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group">
                                    <label>Gambar Tab 4: Strategic Presence</label>
                                    <input type="file" name="about_tab_file_4" accept="image/*">
                                    ${settings.about_tab_img_4 ? `<img src="${settings.about_tab_img_4}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                            </div>
                        </div>

                        <!-- SECTION BANNER & TEKS SEGMEN PRODUK LENGKAP (1 - 5) -->
                        <div class="section-card" style="margin-top: 30px; border: 1px solid #e2e8f0;">
                            <h2><i class="fa-solid fa-layer-group"></i> Kelola Banner & Aplikasi Segmen Produk</h2>
                            
                            <!-- 1. PERSONAL CARE -->
                            <h4 style="margin-top:15px; color:#008744;">1. Personal Care, Cosmetic & Fragrance</h4>
                            <div class="form-grid">
                                <div class="form-group">
                                    <label>Judul Segment 1</label>
                                    <input type="text" name="segment_personal_care_title" value="${settings.segment_personal_care_title || ''}">
                                </div>  
                                <div class="form-group">
                                    <label>Banner Segment 1</label>
                                    <input type="file" name="segment_personal_care_bg_file" accept="image/*">
                                    ${settings.segment_personal_care_bg ? `<img src="${settings.segment_personal_care_bg}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group full-width">
                                    <label>Deskripsi / Paragraf Intro Segment 1</label>
                                    <textarea name="segment_personal_care_intro" rows="3">${settings.segment_personal_care_intro || ''}</textarea>
                                </div>
                                <div class="form-group">
                                    <label>Judul App 1</label>
                                    <input type="text" name="app_pc_cosmetics_title" value="${settings.app_pc_cosmetics_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 1</label>
                                    <input type="file" name="app_pc_cosmetics_img_file" accept="image/*">
                                    ${settings.app_pc_cosmetics_img ? `<img src="${settings.app_pc_cosmetics_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group">
                                    <label>Judul App 2</label>
                                    <input type="text" name="app_pc_skincare_title" value="${settings.app_pc_skincare_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 2</label>
                                    <input type="file" name="app_pc_skincare_img_file" accept="image/*">
                                    ${settings.app_pc_skincare_img ? `<img src="${settings.app_pc_skincare_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group">
                                    <label>Judul App 3</label>
                                    <input type="text" name="app_pc_bath_title" value="${settings.app_pc_bath_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 3</label>
                                    <input type="file" name="app_pc_bath_img_file" accept="image/*">
                                    ${settings.app_pc_bath_img ? `<img src="${settings.app_pc_bath_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group">
                                    <label>Judul App 4</label>
                                    <input type="text" name="app_pc_haircare_title" value="${settings.app_pc_haircare_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 4</label>
                                    <input type="file" name="app_pc_haircare_img_file" accept="image/*">
                                    ${settings.app_pc_haircare_img ? `<img src="${settings.app_pc_haircare_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                            </div>

                            <hr style="border: 0; border-top: 1px dashed #cbd5e0; margin: 20px 0;">

                            <!-- 2. Pharmaceutical & Nutraceutical -->
                            <h4 style="color:#008744;">2. Pharmaceutical & Nutraceutical</h4>
                            <div class="form-grid">
                                <div class="form-group">
                                    <label>Judul Segment 2</label>
                                    <input type="text" name="segment_pharma_title" value="${settings.segment_pharma_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Banner Segment 2</label>
                                    <input type="file" name="segment_pharma_bg_file" accept="image/*">
                                    ${settings.segment_pharma_bg ? `<img src="${settings.segment_pharma_bg}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group full-width">
                                    <label>Deskripsi / Paragraf Intro Segment 2</label>
                                    <textarea name="segment_pharma_intro" rows="3">${settings.segment_pharma_intro || ''}</textarea>
                                </div>
                                <div class="form-group">
                                    <label>Judul App 1</label>
                                    <input type="text" name="app_pharma_pharma_title" value="${settings.app_pharma_pharma_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 1</label>
                                    <input type="file" name="app_pharma_pharma_img_file" accept="image/*">
                                    ${settings.app_pharma_pharma_img ? `<img src="${settings.app_pharma_pharma_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group">
                                    <label>Judul App 2</label>
                                    <input type="text" name="app_pharma_food_title" value="${settings.app_pharma_food_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 2</label>
                                    <input type="file" name="app_pharma_food_img_file" accept="image/*">
                                    ${settings.app_pharma_food_img ? `<img src="${settings.app_pharma_food_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group">
                                    <label>Judul App 3</label>
                                    <input type="text" name="app_pharma_excipient_title" value="${settings.app_pharma_excipient_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 3</label>
                                    <input type="file" name="app_pharma_excipient_img_file" accept="image/*">
                                    ${settings.app_pharma_excipient_img ? `<img src="${settings.app_pharma_excipient_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                            </div>

                            <hr style="border: 0; border-top: 1px dashed #cbd5e0; margin: 20px 0;">

                            <!-- 3. HOME CARE and I&I -->
                            <h4 style="color:#008744;">3. Home Care and I&I</h4>
                            <div class="form-grid">
                                <div class="form-group">
                                    <label>Judul Segment 3</label>
                                    <input type="text" name="segment_homecare_title" value="${settings.segment_homecare_title || ''}">
                                </div> 
                                <div class="form-group">
                                    <label>Banner Segment 3</label>
                                    <input type="file" name="segment_homecare_bg_file" accept="image/*">
                                    ${settings.segment_homecare_bg ? `<img src="${settings.segment_homecare_bg}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group full-width">
                                    <label>Deskripsi / Paragraf Intro Segment 3</label>
                                    <textarea name="segment_homecare_intro" rows="3">${settings.segment_homecare_intro || ''}</textarea>
                                </div>
                                <div class="form-group">
                                    <label>Judul App 1</label>
                                    <input type="text" name="app_homecare_home_title" value="${settings.app_homecare_home_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 1</label>
                                    <input type="file" name="app_homecare_home_img_file" accept="image/*">
                                    ${settings.app_homecare_home_img ? `<img src="${settings.app_homecare_home_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group">
                                    <label>Judul App 2</label>
                                    <input type="text" name="app_homecare_inst_title" value="${settings.app_homecare_inst_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 2</label>
                                    <input type="file" name="app_homecare_inst_img_file" accept="image/*">
                                    ${settings.app_homecare_inst_img ? `<img src="${settings.app_homecare_inst_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group">
                                    <label>Judul App 3</label>
                                    <input type="text" name="app_homecare_ind_title" value="${settings.app_homecare_ind_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 3</label>
                                    <input type="file" name="app_homecare_ind_img_file" accept="image/*">
                                    ${settings.app_homecare_ind_img ? `<img src="${settings.app_homecare_ind_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                            </div>

                            <hr style="border: 0; border-top: 1px dashed #cbd5e0; margin: 20px 0;">

                            <!-- 4. VETERINARY & FEEDMILL -->
                            <h4 style="color:#008744;">4. Feedmill & Animal Health</h4>
                            <div class="form-grid">
                                <div class="form-group">
                                    <label>Judul Segment 4</label>
                                    <input type="text" name="segment_vet_title" value="${settings.segment_vet_title || ''}">
                                </div> 
                                <div class="form-group">
                                    <label>Banner Segment 4</label>
                                    <input type="file" name="segment_vet_bg_file" accept="image/*">
                                    ${settings.segment_vet_bg ? `<img src="${settings.segment_vet_bg}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group full-width">
                                    <label>Deskripsi / Paragraf Intro Segment 4</label>
                                    <textarea name="segment_vet_intro" rows="3">${settings.segment_vet_intro || ''}</textarea>
                                </div>
                                <div class="form-group">
                                    <label>Judul App 1</label>
                                    <input type="text" name="app_vet_aqua_title" value="${settings.app_vet_aqua_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 1</label>
                                    <input type="file" name="app_vet_aqua_img_file" accept="image/*">
                                    ${settings.app_vet_aqua_img ? `<img src="${settings.app_vet_aqua_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group">
                                    <label>Judul App 2</label>
                                    <input type="text" name="app_vet_livestock_title" value="${settings.app_vet_livestock_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 2</label>
                                    <input type="file" name="app_vet_livestock_img_file" accept="image/*">
                                    ${settings.app_vet_livestock_img ? `<img src="${settings.app_vet_livestock_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                            </div>

                            <hr style="border: 0; border-top: 1px dashed #cbd5e0; margin: 20px 0;">

                            <!-- 5. PROCESSING CHEMICALS -->
                            <h4 style="color:#008744;">5. Processing Chemicals</h4>
                            <div class="form-grid">
                                <div class="form-group">
                                    <label>Judul Segment 5</label>
                                    <input type="text" name="segment_processing_title" value="${settings.segment_processing_title || ''}">
                                </div> 
                                <div class="form-group full-width">
                                    <label>Deskripsi / Paragraf Intro Segmen 5 (Area Putih)</label>
                                    <textarea name="segment_processing_intro" rows="3">${settings.segment_processing_intro || ''}</textarea>
                                </div>
                                <div class="form-group">
                                    <label>Banner Segment 5</label>
                                    <input type="file" name="segment_processing_bg_file" accept="image/*">
                                    ${settings.segment_processing_bg ? `<img src="${settings.segment_processing_bg}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>

                                <div class="form-group">
                                    <label>Judul App 1</label>
                                    <input type="text" name="app_proc_metalworking_title" value="${settings.app_proc_metalworking_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 1</label>
                                    <input type="file" name="app_proc_metalworking_img_file" accept="image/*">
                                    ${settings.app_proc_metalworking_img ? `<img src="${settings.app_proc_metalworking_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group full-width">
                                    <label>Deskripsi App 1</label>
                                    <textarea name="processing_metalworking_desc" rows="2">${settings.processing_metalworking_desc || ''}</textarea>
                                </div>

                                <div class="form-group">
                                    <label>Judul App 2</label>
                                    <input type="text" name="app_proc_battery_title" value="${settings.app_proc_battery_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 2</label>
                                    <input type="file" name="app_proc_battery_img_file" accept="image/*">
                                    ${settings.app_proc_battery_img ? `<img src="${settings.app_proc_battery_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group full-width">
                                    <label>Deskripsi App 2</label>
                                    <textarea name="processing_battery_desc" rows="2">${settings.processing_battery_desc || ''}</textarea>
                                </div>

                                <div class="form-group">
                                    <label>Judul App 3</label>
                                    <input type="text" name="app_proc_textile_title" value="${settings.app_proc_textile_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 3</label>
                                    <input type="file" name="app_proc_textile_img_file" accept="image/*">
                                    ${settings.app_proc_textile_img ? `<img src="${settings.app_proc_textile_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group full-width">
                                    <label>Deskripsi App 3</label>
                                    <textarea name="processing_textile_desc" rows="2">${settings.processing_textile_desc || ''}</textarea>
                                </div>

                                <div class="form-group">
                                    <label>Judul App 4</label>
                                    <input type="text" name="app_proc_water_title" value="${settings.app_proc_water_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 4</label>
                                    <input type="file" name="app_proc_water_img_file" accept="image/*">
                                    ${settings.app_proc_water_img ? `<img src="${settings.app_proc_water_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group full-width">
                                    <label>Deskripsi App 4</label>
                                    <textarea name="processing_water_desc" rows="2">${settings.processing_water_desc || ''}</textarea>
                                </div>

                                <div class="form-group">
                                    <label>Judul App 5</label>
                                    <input type="text" name="app_proc_cropcare_title" value="${settings.app_proc_cropcare_title || ''}">
                                </div>
                                <div class="form-group">
                                    <label>Gambar App 5</label>
                                    <input type="file" name="app_proc_cropcare_img_file" accept="image/*">
                                    ${settings.app_proc_cropcare_img ? `<img src="${settings.app_proc_cropcare_img}" class="preview-img" style="max-height: 60px;">` : ''}
                                </div>
                                <div class="form-group full-width">
                                    <label>Deskripsi App 5</label>
                                    <textarea name="processing_cropcare_desc" rows="2">${settings.processing_cropcare_desc || ''}</textarea>
                                </div>
                            </div>
                            <hr style="border: 0; border-top: 1px dashed #cbd5e0; margin: 20px 0;">

                        </div>
                    </div>

                    <div class="section-card">
                        <h2><i class="fa-solid fa-shoe-prints"></i> Bagian 3: Footer Lengkap</h2>
                        <div class="form-grid">
                            <div class="form-group full-width">
                                <label>Nama Perusahaan Footer</label>
                                <input type="text" name="footer_company_name" value="${settings.footer_company_name || ''}">
                            </div>
                            <div class="form-group full-width">
                                <label>Alamat Lengkap</label>
                                <textarea name="footer_address" rows="4">${settings.footer_address || ''}</textarea>
                            </div>
                            <div class="form-group">
                                <label>Nomor Telepon Head Office</label>
                                <input type="text" name="footer_phone" value="${settings.footer_phone || ''}">
                            </div>
                            <div class="form-group">
                                <label>Jam Kerja / Operasional</label>
                                <input type="text" name="footer_working_hours" value="${settings.footer_working_hours || ''}">
                            </div>
                            <div class="form-group">
                                <label>URL LinkedIn</label>
                                <input type="url" name="footer_linkedin" value="${settings.footer_linkedin || ''}">
                            </div>
                            <div class="form-group">
                                <label>URL Facebook</label>
                                <input type="url" name="footer_facebook" value="${settings.footer_facebook || ''}">
                            </div>
                            <div class="form-group">
                                <label>URL Instagram</label>
                                <input type="url" name="footer_instagram" value="${settings.footer_instagram || ''}">
                            </div>
                            <div class="form-group">
                                <label>Teks Hak Cipta (Copyright)</label>
                                <input type="text" name="footer_copyright" value="${settings.footer_copyright || ''}">
                            </div>
                        </div>
                    </div>

                    <div class="section-card">
                        <h2><i class="fa-solid fa-envelope"></i> Bagian 4: Contact Us & Newsletter</h2>
                        <div class="form-grid">
                            <div class="form-group full-width">
                                <label>Judul Heading Form Contact Us</label>
                                <input type="text" name="contact_heading" value="${settings.contact_heading || 'Let us know what you need'}">
                            </div>
                            <div class="form-group full-width">
                                <label>Judul Newsletter</label>
                                <input type="text" name="news_newsletter_title" value="${settings.news_newsletter_title || ''}">
                            </div>
                            <div class="form-group full-width">
                                <label>Deskripsi / Subtitle Newsletter</label>
                                <textarea name="news_newsletter_text" rows="2">${settings.news_newsletter_text || ''}</textarea>
                            </div>
                        </div>
                    </div>

                    <div style="margin-bottom: 40px; text-align: right;">
                        <button type="submit" class="btn-save"><i class="fa-solid fa-floppy-disk"></i> Simpan Semua Perubahan</button>
                    </div>
                </form>

                <!-- SECTION KELOLA TRANSLATIONS (NON-HARDCODE) -->
                <div class="section-card">
                    <h2><i class="fa-solid fa-language"></i> Kelola Terjemahan Bahasa (En / Id)</h2>
                    <form action="/admin/cms/translations/update" method="POST">
                        <div class="table-responsive">
                            <table>
                                <thead>
                                    <tr>
                                        <th style="width: 25%;">Translation Key</th>
                                        <th style="width: 37.5%;">Bahasa Inggris (en_text)</th>
                                        <th style="width: 37.5%;">Bahasa Indonesia (id_text)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${transRows}
                                </tbody>
                            </table>
                        </div>
                        <div style="margin-top: 20px; text-align: right;">
                            <button type="submit" class="btn-save"><i class="fa-solid fa-floppy-disk"></i> Simpan Terjemahan</button>
                        </div>
                    </form>
                </div>

                <div class="section-card">
                    <h2><i class="fa-solid fa-handshake"></i> Bagian 5: Kelola Our Partners (Marquee Slider)</h2>
                    <form action="/admin/partners/add" method="POST" enctype="multipart/form-data" style="margin-bottom: 25px;">
                        <div class="form-grid">
                            <div class="form-group">
                                <label>Nama Partner</label>
                                <input type="text" name="name" required placeholder="Contoh: Evyap">
                            </div>
                            <div class="form-group">
                                <label>URL Website Partner</label>
                                <input type="url" name="website_url" placeholder="https://example.com">
                            </div>
                            <div class="form-group full-width">
                                <label>File Logo Partner</label>
                                <input type="file" name="logo" accept="image/*" required>
                            </div>
                        </div>
                        <button type="submit" class="btn-save" style="background:#3182ce;"><i class="fa-solid fa-plus"></i> Tambah Partner Baru</button>
                    </form>

                    <div class="table-responsive">
                        <table>
                            <thead>
                                <tr><th style="width: 100px; text-align: center;">Logo</th><th>Nama Partner</th><th>URL Website</th><th style="width: 120px; text-align: center;">Aksi</th></tr>
                            </thead>
                            <tbody>${partnerRows.length > 0 ? partnerRows : '<tr><td colspan="4" style="text-align:center;">Belum ada partner.</td></tr>'}</tbody>
                        </table>
                    </div>
                </div>
            </div>

            <div id="editPartnerModal" class="modal-overlay">
                <div class="modal-box">
                    <h3 style="margin-top:0; color:#008744;">Edit Partner</h3>
                    <form id="editPartnerForm" method="POST" enctype="multipart/form-data">
                        <div class="form-group" style="margin-bottom:15px;">
                            <label style="display:block; font-weight:600; margin-bottom:5px;">Nama Partner</label>
                            <input type="text" id="editPartnerName" name="name" required style="width:100%; padding:8px; box-sizing:border-box;">
                        </div>
                        <div class="form-group" style="margin-bottom:15px;">
                            <label style="display:block; font-weight:600; margin-bottom:5px;">URL Website Partner</label>
                            <input type="url" id="editPartnerWebsite" name="website_url" style="width:100%; padding:8px; box-sizing:border-box;">
                        </div>
                        <div class="form-group" style="margin-bottom:15px;">
                            <label style="display:block; font-weight:600; margin-bottom:5px;">Ganti Logo Partner (Opsional)</label>
                            <div id="currentLogoPreview" style="margin-bottom:10px;"></div>
                            <input type="file" name="logo" accept="image/*">
                        </div>
                        <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:20px;">
                            <button type="button" onclick="closeEditPartnerModal()" style="padding:8px 16px; border:none; background:#cbd5e0; border-radius:4px; cursor:pointer;">Batal</button>
                            <button type="submit" style="padding:8px 16px; border:none; background:#008744; color:#fff; font-weight:600; border-radius:4px; cursor:pointer;">Simpan Perubahan</button>
                        </div>
                    </form>
                </div>
            </div>

<div id="deletePartnerModal" class="modal-overlay" onclick="if(event.target === this) closeDeletePartnerModal()">
                <div class="modal-card">
                    <div class="modal-icon"><i class="fa-solid fa-triangle-exclamation"></i></div>
                    <h3>Konfirmasi Hapus Partner</h3>
                    <p id="deletePartnerModalText">Apakah Anda yakin ingin menghapus partner ini?</p>
                    <div class="modal-actions">
                        <button type="button" class="btn-modal-cancel" onclick="closeDeletePartnerModal()">Batal</button>
                        <button type="button" class="btn-modal-confirm" onclick="submitDeletePartner()">Ya, Hapus</button>
                    </div>
                </div>
            </div>
            <form id="deletePartnerForm" method="POST" style="display: none;"></form>

            <script>
                function openEditPartnerModal(id, name, website, logoUrl) {
                    document.getElementById('editPartnerForm').action = '/admin/partners/edit/' + id;
                    document.getElementById('editPartnerName').value = name;
                    document.getElementById('editPartnerWebsite').value = website;
                    document.getElementById('currentLogoPreview').innerHTML = logoUrl ? '<img src="' + logoUrl + '" style="height:40px; border:1px solid #ddd; padding:3px; border-radius:4px;">' : '';
                    document.getElementById('editPartnerModal').classList.add('active');
                }
                function closeEditPartnerModal() {
                    document.getElementById('editPartnerModal').classList.remove('active');
                }
                function openDeletePartnerModal(id, name) {
                    document.getElementById('deletePartnerModalText').innerHTML = 'Apakah Anda yakin ingin menghapus partner <strong>"' + name + '"</strong>?';
                    document.getElementById('deletePartnerForm').action = '/admin/partners/delete/' + id;
                    document.getElementById('deletePartnerModal').classList.add('active');
                }
                function closeDeletePartnerModal() {
                    document.getElementById('deletePartnerModal').classList.remove('active');
                }
                function submitDeletePartner() {
                    document.getElementById('deletePartnerForm').submit();
                }
            </script>
        </body>
        </html>
    `);
});

// ==========================================
// API ENDPOINTS UNTUK TRANSLATIONS (NON-HARDCODE)
// ==========================================
app.get('/api/translations', (req, res) => {
    try {
        const result = db.exec(`SELECT translation_key, en_text, id_text FROM translations`);
        let translations = { en: {}, id: {} };
        
        if (result.length > 0) {
            result[0].values.forEach(row => {
                const [key, enText, idText] = row;
                translations.en[key] = enText;
                translations.id[key] = idText;
            });
        }
        res.json(translations);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/admin/cms/translations/update', (req, res) => {
    if (!req.session.user || req.session.user.role !== 'admin') return res.status(403).send('Unauthorized');
    
    try {
        const body = req.body;
        
        for (const [key, value] of Object.entries(body)) {
            if (key.startsWith('en_')) {
                const tKey = key.replace('en_', '');
                db.run(`UPDATE translations SET en_text = ? WHERE translation_key = ?`, [value, tKey]);
            } else if (key.startsWith('id_')) {
                const tKey = key.replace('id_', '');
                db.run(`UPDATE translations SET id_text = ? WHERE translation_key = ?`, [value, tKey]);
            }
        }
        
        saveDatabase();
        res.redirect('/admin/cms');
    } catch (err) {
        res.status(500).send('Gagal memperbarui terjemahan: ' + err.message);
    }
});

// Update Pengaturan CMS & Handle Multi-Upload File Gambar Lengkap
// Update Pengaturan CMS & Handle Multi-Upload File Gambar Lengkap
app.post('/admin/settings/update', (req, res) => {
    upload.fields([
        { name: 'logo_white_file', maxCount: 1 },
        { name: 'logo_dark_file', maxCount: 1 },
        { name: 'hero_bg_file_1', maxCount: 1 },
        { name: 'hero_bg_file_2', maxCount: 1 },
        { name: 'hero_bg_file_3', maxCount: 1 },
        { name: 'hero_bg_file_4', maxCount: 1 },
        { name: 'hero_bg_file_5', maxCount: 1 },
        { name: 'cta_bg_file', maxCount: 1 },
        { name: 'about_bg_file', maxCount: 1 },
        { name: 'about_tab_file_1', maxCount: 1 },
        { name: 'about_tab_file_2', maxCount: 1 },
        { name: 'about_tab_file_3', maxCount: 1 },
        { name: 'about_tab_file_4', maxCount: 1 },
        { name: 'contact_bg_file', maxCount: 1 },
        { name: 'news_bg_file', maxCount: 1 },
        { name: 'newsletter_bg_file', maxCount: 1 },
        { name: 'segment_personal_care_bg_file', maxCount: 1 },
        { name: 'segment_pharma_bg_file', maxCount: 1 },
        { name: 'segment_homecare_bg_file', maxCount: 1 },
        { name: 'segment_vet_bg_file', maxCount: 1 },
        { name: 'segment_processing_bg_file', maxCount: 1 },
        { name: 'app_pc_cosmetics_img_file', maxCount: 1 },
        { name: 'app_pc_skincare_img_file', maxCount: 1 },
        { name: 'app_pc_bath_img_file', maxCount: 1 },
        { name: 'app_pc_haircare_img_file', maxCount: 1 },
        { name: 'app_pharma_pharma_img_file', maxCount: 1 },
        { name: 'app_pharma_food_img_file', maxCount: 1 },
        { name: 'app_pharma_excipient_img_file', maxCount: 1 },
        { name: 'app_homecare_home_img_file', maxCount: 1 },
        { name: 'app_homecare_inst_img_file', maxCount: 1 },
        { name: 'app_homecare_ind_img_file', maxCount: 1 },
        { name: 'app_vet_aqua_img_file', maxCount: 1 },
        { name: 'app_vet_livestock_img_file', maxCount: 1 },
        { name: 'app_proc_metalworking_img_file', maxCount: 1 },
        { name: 'app_proc_battery_img_file', maxCount: 1 },
        { name: 'app_proc_textile_img_file', maxCount: 1 },
        { name: 'app_proc_water_img_file', maxCount: 1 },
        { name: 'app_proc_cropcare_img_file', maxCount: 1 }
    ])(req, res, function (err) {
        if (err) return res.status(500).send('Gagal mengunggah gambar: ' + err.message);
        if (!req.session.user || req.session.user.role !== 'admin') return res.status(403).send('Unauthorized');

        try {
            const formData = req.body || {};
            for (const [key, value] of Object.entries(formData)) {
                if (value !== undefined && value !== null) {
                    db.run(`INSERT OR REPLACE INTO site_settings (key, value) VALUES (?, ?)`, [key, value]);
                }
            }

            const fileKeys = [
                { field: 'logo_white_file', dbKey: 'logo_white' },
                { field: 'logo_dark_file', dbKey: 'logo_dark' },
                { field: 'hero_bg_file_1', dbKey: 'hero_bg_image_1' },
                { field: 'hero_bg_file_2', dbKey: 'hero_bg_image_2' },
                { field: 'hero_bg_file_3', dbKey: 'hero_bg_image_3' },
                { field: 'hero_bg_file_4', dbKey: 'hero_bg_image_4' },
                { field: 'hero_bg_file_5', dbKey: 'hero_bg_image_5' },
                { field: 'cta_bg_file', dbKey: 'cta_bg_image' },
                { field: 'contact_bg_file', dbKey: 'contact_bg_image' },
                { field: 'about_bg_file', dbKey: 'about_bg_image' },
                { field: 'about_tab_file_1', dbKey: 'about_tab_img_1' },
                { field: 'about_tab_file_2', dbKey: 'about_tab_img_2' },
                { field: 'about_tab_file_3', dbKey: 'about_tab_img_3' },
                { field: 'about_tab_file_4', dbKey: 'about_tab_img_4' },
                { field: 'news_bg_file', dbKey: 'news_bg_image' },
                { field: 'newsletter_bg_file', dbKey: 'newsletter_bg_image' },
                { field: 'segment_personal_care_bg_file', dbKey: 'segment_personal_care_bg' },
                { field: 'segment_pharma_bg_file', dbKey: 'segment_pharma_bg' },
                { field: 'segment_homecare_bg_file', dbKey: 'segment_homecare_bg' },
                { field: 'segment_vet_bg_file', dbKey: 'segment_vet_bg' },
                { field: 'segment_processing_bg_file', dbKey: 'segment_processing_bg' },
                { field: 'app_pc_cosmetics_img_file', dbKey: 'app_pc_cosmetics_img' },
                { field: 'app_pc_skincare_img_file', dbKey: 'app_pc_skincare_img' },
                { field: 'app_pc_bath_img_file', dbKey: 'app_pc_bath_img' },
                { field: 'app_pc_haircare_img_file', dbKey: 'app_pc_haircare_img' },
                { field: 'app_pharma_pharma_img_file', dbKey: 'app_pharma_pharma_img' },
                { field: 'app_pharma_food_img_file', dbKey: 'app_pharma_food_img' },
                { field: 'app_pharma_excipient_img_file', dbKey: 'app_pharma_excipient_img' },
                { field: 'app_homecare_home_img_file', dbKey: 'app_homecare_home_img' },
                { field: 'app_homecare_inst_img_file', dbKey: 'app_homecare_inst_img' },
                { field: 'app_homecare_ind_img_file', dbKey: 'app_homecare_ind_img' },
                { field: 'app_vet_aqua_img_file', dbKey: 'app_vet_aqua_img' },
                { field: 'app_vet_livestock_img_file', dbKey: 'app_vet_livestock_img' },
                { field: 'app_proc_metalworking_img_file', dbKey: 'app_proc_metalworking_img' },
                { field: 'app_proc_battery_img_file', dbKey: 'app_proc_battery_img' },
                { field: 'app_proc_textile_img_file', dbKey: 'app_proc_textile_img' },
                { field: 'app_proc_water_img_file', dbKey: 'app_proc_water_img' },
                { field: 'app_proc_cropcare_img_file', dbKey: 'app_proc_cropcare_img' }
            ];

            if (req.files) {
                fileKeys.forEach(item => {
                    if (req.files[item.field] && req.files[item.field][0]) {
                        const imgPath = '/uploads/' + req.files[item.field][0].filename;
                        db.run(`INSERT OR REPLACE INTO site_settings (key, value) VALUES (?, ?)`, [item.dbKey, imgPath]);
                    }
                });
            }

            // PANGGIL saveDatabase() AGAR TERSIMPAN KE FILE FISIK TRIAARTH.SQLITE
            saveDatabase();
            
            res.redirect('/admin/cms');
        } catch (dbErr) {
            res.status(500).send('Gagal memperbarui pengaturan: ' + dbErr.message);
        }
    });
});

app.post('/admin/partners/add', upload.single('logo'), (req, res) => {
    if (!req.session.user || req.session.user.role !== 'admin') return res.status(403).send('Unauthorized');
    const { name, website_url } = req.body;
    const logoUrl = req.file ? `/uploads/${req.file.filename}` : '';

    try {
        db.run(`INSERT INTO partners (name, logo_url, website_url) VALUES (?, ?, ?)`, [name, logoUrl, website_url]);
        saveDatabase();
        res.redirect('/admin/cms');
    } catch (err) {
        res.status(500).send('Gagal menambah partner: ' + err.message);
    }
});

app.post('/admin/partners/edit/:id', upload.single('logo'), (req, res) => {
    if (!req.session.user || req.session.user.role !== 'admin') return res.status(403).send('Unauthorized');

    const { name, website_url } = req.body;
    const partnerId = req.params.id;

    try {
        if (req.file) {
            const logoUrl = `/uploads/${req.file.filename}`;
            db.run(`UPDATE partners SET name = ?, website_url = ?, logo_url = ? WHERE id = ?`, [name, website_url, logoUrl, partnerId]);
        } else {
            db.run(`UPDATE partners SET name = ?, website_url = ? WHERE id = ?`, [name, website_url, partnerId]);
        }
        saveDatabase();
        res.redirect('/admin/cms');
    } catch (err) {
        res.status(500).send('Gagal memperbarui partner: ' + err.message);
    }
});

app.post('/admin/partners/delete/:id', (req, res) => {
    if (!req.session.user || req.session.user.role !== 'admin') return res.status(403).send('Unauthorized');
    try {
        db.run(`DELETE FROM partners WHERE id = ?`, [req.params.id]);
        saveDatabase();
        res.redirect('/admin/cms');
    } catch (err) {
        res.status(500).send('Gagal menghapus partner: ' + err.message);
    }
});

// API untuk mengambil SEMUA produk lintas segmen
app.get('/api/all-products', (req, res) => {
    try {
        const result = db.exec(`SELECT * FROM products`);
        let products = [];
        if (result.length > 0) {
            const columns = result[0].columns;
            products = result[0].values.map(row => {
                let obj = {};
                columns.forEach((col, i) => obj[col] = row[i]);
                return obj;
            });
        }
        res.json(products);
    } catch (err) {
        console.error(err.message);
        res.status(500).json({ error: 'Gagal mengambil data produk' });
    }
});

// API untuk mengambil opsi filter global (Principal, Segment, Function, Application)
app.get('/api/all-filter-options', (req, res) => {
    try {
        const result = db.exec(`SELECT DISTINCT principal, segment, function, application FROM products`);
        let rows = [];
        if (result.length > 0) {
            const columns = result[0].columns;
            rows = result[0].values.map(row => {
                let obj = {};
                columns.forEach((col, i) => obj[col] = row[i]);
                return obj;
            });
        }
        
        const principals = [...new Set(rows.map(r => r.principal).filter(Boolean))].sort();
        const segments = [...new Set(rows.map(r => r.segment).filter(Boolean))].sort();
        const functions = [...new Set(rows.map(r => r.function).filter(Boolean))].sort();
        const applications = [...new Set(rows.map(r => r.application).filter(Boolean))].sort();

        res.json({ principals, segments, functions, applications });
    } catch (err) {
        console.error(err.message);
        res.status(500).json({ error: 'Gagal mengambil opsi filter' });
    }
});

// ==========================================
// API PUBLIK
// ==========================================
app.get('/api/site-settings', (req, res) => {
    try {
        const result = db.exec(`SELECT * FROM site_settings`);
        let settings = {};
        if (result.length > 0) {
            result[0].values.forEach(row => { settings[row[0]] = row[1]; });
        }
        res.json(settings);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/partners', (req, res) => {
    try {
        const result = db.exec(`SELECT * FROM partners ORDER BY id DESC`);
        let partners = [];
        if (result.length > 0) {
            const cols = result[0].columns;
            partners = result[0].values.map(row => {
                let obj = {}; cols.forEach((c, i) => obj[c] = row[i]); return obj;
            });
        }
        res.json(partners);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Helper kecil untuk memilih bahasa artikel dengan fallback ke English
function localizeArticle(article, lang) {
    const isId = lang === 'id';
    return {
        ...article,
        title: (isId && article.title_id && article.title_id.trim() !== '') ? article.title_id : article.title,
        content: (isId && article.content_id && article.content_id.trim() !== '') ? article.content_id : article.content
    };
}

app.get('/api/news', (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = 6; // 6 berita per halaman
        const offset = (page - 1) * limit;
        const lang = req.query.lang || 'en';

        // Hitung total berita keseluruhan
        const countStmt = db.prepare(`SELECT COUNT(*) as total FROM news`);
        let totalNews = 0;
        if (countStmt.step()) {
            totalNews = countStmt.getAsObject().total;
        }
        countStmt.free();

        // Ambil data berita sesuai halaman (LIMIT & OFFSET)
        const stmt = db.prepare(`
            SELECT news.*, users.name as author_name 
            FROM news 
            JOIN users ON news.author_id = users.id 
            ORDER BY created_at DESC 
            LIMIT ? OFFSET ?
        `);
        stmt.bind([limit, offset]);

        let newsList = [];
        while (stmt.step()) {
            newsList.push(stmt.getAsObject());
        }
        stmt.free();

        const localizedNews = newsList.map(item => localizeArticle(item, lang));

        res.json({
            news: localizedNews,
            currentPage: page,
            totalPages: Math.ceil(totalNews / limit)
        });
    } catch (err) {
        res.status(500).json({ error: 'Failed to load news' });
    }
});

// ==========================================
// EXPORT PRODUK KE EXCEL (.XLSX)
// ==========================================
app.get('/admin/products/export', (req, res) => {
    if (!isEditorOrAdmin(req)) return res.status(403).send('Unauthorized');

    const { segment } = req.query;

    try {
        let stmt;
        if (segment) {
            stmt = db.prepare(`SELECT segment, principal, product_name, inci_name, description, function, application FROM products WHERE segment = ? ORDER BY principal, id ASC`);
            stmt.bind([segment]);
        } else {
            stmt = db.prepare(`SELECT segment, principal, product_name, inci_name, description, function, application FROM products ORDER BY segment, principal, id ASC`);
        }

        const exportRows = [];
        while (stmt.step()) {
            const row = stmt.getAsObject();
            exportRows.push({
                'Segment': row.segment || '',
                'Principal': row.principal || '',
                'Product Name': row.product_name || '',
                'INCI Name': row.inci_name || '',
                'Description': row.description || '',
                'Function': row.function || '',
                'Application': row.application || ''
            });
        }
        stmt.free();

        // Buat worksheet & workbook Excel
        const worksheet = XLSX.utils.json_to_sheet(exportRows);
        
        // Atur lebar kolom agar rapi saat dibuka di Excel
        worksheet['!cols'] = [
            { wch: 35 }, // Segment
            { wch: 20 }, // Principal
            { wch: 30 }, // Product Name
            { wch: 30 }, // INCI Name
            { wch: 50 }, // Description
            { wch: 25 }, // Function
            { wch: 25 }  // Application
        ];

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Products');

        // Konversi ke buffer agar kompatibel dengan Vercel / serverless
        const excelBuffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

        const safeFileName = segment 
            ? `Products_${segment.replace(/[^a-zA-Z0-9]/g, '_')}.xlsx` 
            : `All_Products_${new Date().toISOString().slice(0, 10)}.xlsx`;

        res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.send(excelBuffer);

    } catch (err) {
        res.status(500).send('Gagal meng-export data produk ke Excel: ' + err.message);
    }
});

app.get('/api/news/:slug', (req, res) => {
    try {
        const lang = req.query.lang || 'en';
        const stmt = db.prepare(`SELECT news.*, users.name as author_name FROM news JOIN users ON news.author_id = users.id WHERE news.slug = ?`);
        stmt.bind([req.params.slug]);

        if (stmt.step()) {
            const article = stmt.getAsObject();
            stmt.free();
            res.json(localizeArticle(article, lang));
        } else {
            stmt.free();
            res.status(404).json({ error: 'News not found.' });
        }
    } catch (err) {
        res.status(500).json({ error: 'Kesalahan server' });
    }
});

app.get('/api/check-session', (req, res) => {
    if (req.session.user) {
        res.json({ loggedIn: true, role: req.session.user.role, name: req.session.user.name });
    } else {
        res.json({ loggedIn: false });
    }
});

app.get('/products/:slug', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'product-detail.html'));
});

app.get('/api/products/:slug', (req, res) => {
    try {
        const stmt = db.prepare(`SELECT * FROM products WHERE slug = ?`);
        stmt.bind([req.params.slug]);

        if (stmt.step()) {
            const product = stmt.getAsObject();
            stmt.free();

            res.json(product);
        } else {
            stmt.free();
            res.status(404).json({ error: 'Produk tidak ditemukan' });
        }
    } catch (err) {
        res.status(500).json({ error: 'Kesalahan server' });
    }
});

app.get('/logout', (req, res) => {
    req.session.destroy(() => res.redirect('/signin'));
});

app.post('/admin/products/upload-by-segment', upload.single('product_file'), (req, res) => {
    if (!isEditorOrAdmin(req)) return res.status(403).send('Unauthorized');
    if (!req.file) {
        return res.status(400).send(
            renderMessagePage(
                'File Tidak Ditemukan',
                'Silakan pilih file Excel atau CSV terlebih dahulu.',
                'warning',
                '/admin/products/dashboard',
                'Kembali'
            )
        );
    }

    const ALLOWED_SEGMENTS = [
        'Personal Care, Cosmetic & Fragrance',
        'Pharmaceutical & Nutraceutical',
        'Industrial - Homecare & I&I',
        'Industrial - Feedmill & Animal Health',
        'Industrial - Processing Chemicals',
    ];

    const segmentAliasMap = {
        'personal care, cosmetic & fragrance': 'Personal Care, Cosmetic & Fragrance',
        'pharmaceutical & nutraceutical': 'Pharmaceutical & Nutraceutical',
        'industrial - homecare & i&i': 'Industrial - Homecare & I&I',
        'homecare & i&i': 'Industrial - Homecare & I&I',
        'home care and i&i': 'Industrial - Homecare & I&I',
        'industrial - feedmill & animal health': 'Industrial - Feedmill & Animal Health',
        'feedmill & animal health': 'Industrial - Feedmill & Animal Health',
        'industrial - processing chemicals': 'Industrial - Processing Chemicals',
        'processing chemicals': 'Industrial - Processing Chemicals',
    };

    function resolveValidSegment(rawSegment) {
        if (rawSegment === undefined || rawSegment === null) {
            return { ok: false, reason: 'empty' };
        }
        const cleaned = String(rawSegment).trim();
        if (!cleaned) {
            return { ok: false, reason: 'empty' };
        }

        const mapped = segmentAliasMap[cleaned.toLowerCase()];
        if (mapped && ALLOWED_SEGMENTS.includes(mapped)) {
            return { ok: true, value: mapped };
        }

        const exactMatch = ALLOWED_SEGMENTS.find(s => s.toLowerCase() === cleaned.toLowerCase());
        if (exactMatch) {
            return { ok: true, value: exactMatch };
        }

        return { ok: false, reason: 'invalid', raw: cleaned };
    }

    const cleanupFile = () => {
        if (req.file && fs.existsSync(req.file.path)) {
            try { fs.unlinkSync(req.file.path); } catch (_) {}
        }
    };

    try {
        const workbook = XLSX.readFile(req.file.path);
        const sheetName = workbook.SheetNames[0];
        const sheetData = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName]);

        if (!sheetData || sheetData.length === 0) {
            cleanupFile();
            return res.status(400).send(
                renderMessagePage(
                    'File Kosong',
                    'File Excel/CSV tidak memiliki data baris produk.',
                    'warning',
                    '/admin/products/dashboard',
                    'Kembali'
                )
            );
        }

        const preparedRows = [];
        const invalidRows = [];

        // Tahap 1: Validasi seluruh baris terlebih dahulu (belum ada insert ke DB)
        for (let i = 0; i < sheetData.length; i++) {
            const row = sheetData[i];
            const rowNumber = i + 2; // +2 karena baris 1 adalah header

            const hasAnyValue = Object.values(row).some(val => String(val ?? '').trim() !== '');
            if (!hasAnyValue) continue;

            const productName = String(
                row['Product Name'] || row.product_name || row.Name || row.name || ''
            ).trim();

            const rawSeg = row.Segment ?? row.segment ?? row.SEGMENT;
            const segCheck = resolveValidSegment(rawSeg);

            if (!segCheck.ok) {
                invalidRows.push({
                    rowNumber,
                    productName,
                    reason: segCheck.reason,
                    raw: segCheck.raw || ''
                });
                continue;
            }

            if (productName) {
                preparedRows.push({
                    segment: segCheck.value,
                    principal: String(row.Principal ?? row.principal ?? '-').trim() || '-',
                    productName,
                    inciName: String(row['INCI Name'] ?? row.inci_name ?? row['Chemical Name / INCI Name'] ?? '').trim(),
                    description: String(row.Description ?? row.description ?? '').trim(),
                    func: String(row.Function ?? row.function ?? '').trim(),
                    application: String(row.Application ?? row.application ?? '').trim()
                });
            }
        }

        // Jika ada segment yang kosong atau tidak sesuai, batalkan seluruh upload
        if (invalidRows.length > 0) {
            cleanupFile();

            const detailsHtml = invalidRows.map(item => {
                const prodInfo = item.productName ? ` (Produk: <strong>${item.productName}</strong>)` : '';
                if (item.reason === 'empty') {
                    return `<li>Baris ke-<strong>${item.rowNumber}</strong>${prodInfo}: kolom <strong>Segment</strong> kosong.</li>`;
                }
                return `<li>Baris ke-<strong>${item.rowNumber}</strong>${prodInfo}: nama segment <strong>"${item.raw}"</strong> tidak sesuai.</li>`;
            }).join('');

            const allowedListHtml = ALLOWED_SEGMENTS.map(s => `<li>${s}</li>`).join('');

            return res.status(400).send(
                renderMessagePage(
                    'Nama Segment Tidak Sesuai',
                    `
                        <p style="text-align:left; margin-bottom:10px;">Upload dibatalkan karena ada data segment yang tidak valid (tidak ada data yang disimpan ke database):</p>
                        <ul style="text-align:left; margin:0 0 14px 18px; padding:0; color:#333; font-size:0.92rem;">${detailsHtml}</ul>
                        <p style="text-align:left; margin-bottom:6px; font-size:0.88rem; color:#555;"><strong>Segment yang diperbolehkan:</strong></p>
                        <ul style="text-align:left; margin:0; padding-left:18px; color:#555; font-size:0.85rem;">${allowedListHtml}</ul>
                    `,
                    'warning',
                    '/admin/products/dashboard',
                    'Kembali ke Kelola Produk'
                )
            );
        }

        // Tahap 2: Semua baris lolos validasi -> baru insert ke DB & simpan
        let insertedCount = 0;
        for (const item of preparedRows) {
            const checkStmt = db.prepare(`SELECT COUNT(*) as count FROM products WHERE product_name = ? AND segment = ?`);
            checkStmt.bind([item.productName, item.segment]);
            let exists = false;
            if (checkStmt.step()) {
                if (checkStmt.getAsObject().count > 0) {
                    exists = true;
                }
            }
            checkStmt.free();

            if (!exists) {
                const slug = item.productName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Math.floor(Math.random() * 10000);
                db.run(
                    `INSERT INTO products (segment, principal, product_name, slug, inci_name, description, function, application) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                    [item.segment, item.principal, item.productName, slug, item.inciName, item.description, item.func, item.application]
                );
                insertedCount++;
            }
        }

        saveDatabase();
        cleanupFile();

        res.send(
            renderMessagePage(
                'Berhasil!',
                `Data produk dari file Excel berhasil di-upload (${insertedCount} produk baru ditambahkan, duplikat dilewati).`,
                'success',
                '/admin/products/dashboard',
                'Kembali ke Kelola Produk'
            )
        );
    } catch (err) {
        cleanupFile();
        res.status(500).send('Gagal memproses file Excel/CSV: ' + err.message);
    }
});


app.get('/api/products-by-segment', (req, res) => {
    const { segment } = req.query;
    try {
        let query = `SELECT * FROM products`;
        let params = [];
        if (segment) {
            query += ` WHERE segment = ?`;
            params.push(segment);
        }
        const stmt = db.prepare(query);
        if (params.length > 0) {
            stmt.bind(params);
        }
        
        let products = [];
        while (stmt.step()) {
            let prod = stmt.getAsObject();
            products.push(prod);
        }
        stmt.free();
        res.json(products);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/filter-options', (req, res) => {
    const { segment } = req.query;
    try {
        let queryParams = [];
        let whereClause = '';
        if (segment) {
            whereClause = `WHERE segment = ?`;
            queryParams.push(segment);
        }

        const getValues = (sql, params) => {
            const stmt = db.prepare(sql);
            if (params.length > 0) stmt.bind(params);
            let results = [];
            while (stmt.step()) {
                results.push(stmt.getAsObject());
            }
            stmt.free();
            return results;
        };

        const principalsRes = getValues(`SELECT DISTINCT principal FROM products ${whereClause}`, queryParams);
        const functionsRes = getValues(`SELECT DISTINCT function FROM products ${whereClause}`, queryParams);
        const applicationsRes = getValues(`SELECT DISTINCT application FROM products ${whereClause}`, queryParams);

        // Helper function dengan parameter allowDash (default true atau diatur true agar '-' lolos)
        const extractValues = (resultList, colName, allowDash = true) => {
            return [...new Set(resultList.map(row => row[colName]).filter(val => {
                if (val === null || val === undefined) return false;
                if (!allowDash && val === '-') return false;
                return true;
            }))].sort();
        };

        res.json({
            principals: extractValues(principalsRes, 'principal', true), // Izinkan '-' untuk principals
            functions: extractValues(functionsRes, 'function', true),       // Izinkan '-' jika diperlukan
            applications: extractValues(applicationsRes, 'application', true) // Izinkan '-' jika diperlukan
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// JALANKAN SERVER
// ==========================================
app.listen(PORT, () => {
    console.log(`Server aktif di http://localhost:${PORT}`);
});