const express = require('express');
const session = require('express-session');
const path = require('path');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const fs = require('fs');
const { Pool } = require('pg');
const axios = require('axios');
const crypto = require('crypto');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// ПОДКЛЮЧЕНИЕ К POSTGRESQL
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

// Проверка подключения
pool.connect((err) => {
    if (err) {
        console.error('❌ Ошибка подключения к PostgreSQL:', err.message);
    } else {
        console.log('✅ Подключено к PostgreSQL');
        initDb();
    }
});

// Функции для работы с БД
async function query(sql, params = []) {
    const result = await pool.query(sql, params);
    return result.rows;
}

async function get(sql, params = []) {
    const rows = await query(sql, params);
    return rows[0] || null;
}

async function run(sql, params = []) {
    const result = await pool.query(sql, params);
    return { lastID: result.rows[0]?.id || result.rowCount };
}


// ИНИЦИАЛИЗАЦИЯ БАЗЫ ДАННЫХ
async function initDb() {
    console.log('🔄 Создание таблиц...');
    
    // Таблица пользователей
    await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            name VARCHAR(100) NOT NULL,
            email VARCHAR(100) UNIQUE NOT NULL,
            password VARCHAR(255) NOT NULL,
            role VARCHAR(20) DEFAULT 'user',
            avatar VARCHAR(255),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    console.log('✅ Таблица users создана');
    
    // Таблица услуг
    await pool.query(`
        CREATE TABLE IF NOT EXISTS services (
            id SERIAL PRIMARY KEY,
            name VARCHAR(100) NOT NULL,
            description TEXT,
            price DECIMAL(10,2) DEFAULT 0,
            image VARCHAR(255),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    console.log('✅ Таблица services создана');
    
    // Таблица заявок
    await pool.query(`
        CREATE TABLE IF NOT EXISTS requests (
            id SERIAL PRIMARY KEY,
            user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            name VARCHAR(100) NOT NULL,
            phone VARCHAR(20) NOT NULL,
            service VARCHAR(100) NOT NULL,
            description TEXT,
            address VARCHAR(255),
            preferred_date VARCHAR(50),
            status VARCHAR(20) DEFAULT 'new',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    console.log('✅ Таблица requests создана');
    
    // Таблица отзывов
    await pool.query(`
        CREATE TABLE IF NOT EXISTS reviews (
            id SERIAL PRIMARY KEY,
            user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            user_name VARCHAR(100) NOT NULL,
            rating INTEGER DEFAULT 5,
            comment TEXT NOT NULL,
            master_response TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    console.log('✅ Таблица reviews создана');
    
    // Таблица новостей
    await pool.query(`
        CREATE TABLE IF NOT EXISTS news (
            id SERIAL PRIMARY KEY,
            title VARCHAR(200) NOT NULL,
            content TEXT NOT NULL,
            image VARCHAR(255),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    console.log('✅ Таблица news создана');
    
    // Таблица вакансий
    await pool.query(`
        CREATE TABLE IF NOT EXISTS vacancies (
            id SERIAL PRIMARY KEY,
            title VARCHAR(100) NOT NULL,
            description TEXT NOT NULL,
            requirements TEXT,
            salary VARCHAR(100),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    console.log('✅ Таблица vacancies создана');
    
    // Таблица фотографий
    await pool.query(`
        CREATE TABLE IF NOT EXISTS photos (
            id SERIAL PRIMARY KEY,
            title VARCHAR(200),
            image VARCHAR(255) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    console.log('✅ Таблица photos создана');
    
    // Таблица диалогов AI
    await pool.query(`
        CREATE TABLE IF NOT EXISTS chat_logs (
            id SERIAL PRIMARY KEY,
            user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            user_message TEXT NOT NULL,
            bot_response TEXT NOT NULL,
            intent VARCHAR(50),
            rating INTEGER,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    console.log('✅ Таблица chat_logs создана');
    
    // ============================================
    // ДОБАВЛЕНИЕ НАЧАЛЬНЫХ ДАННЫХ
    // ============================================
    
    // Проверяем и добавляем администратора
    const adminExists = await get('SELECT id FROM users WHERE email = $1', ['admin@example.com']);
    if (!adminExists) {
        const hashedAdmin = await bcrypt.hash('admin123', 10);
        await run(
            `INSERT INTO users (name, email, password, role, avatar) VALUES ($1, $2, $3, $4, $5)`,
            ['Администратор', 'admin@example.com', hashedAdmin, 'admin', '/uploads/default-avatar.png']
        );
        console.log('✅ Создан администратор');
    }
    
    // Проверяем и добавляем мастера
    const masterExists = await get('SELECT id FROM users WHERE email = $1', ['master@example.com']);
    if (!masterExists) {
        const hashedMaster = await bcrypt.hash('master123', 10);
        await run(
            `INSERT INTO users (name, email, password, role, avatar) VALUES ($1, $2, $3, $4, $5)`,
            ['Иван Мастеров', 'master@example.com', hashedMaster, 'master', '/uploads/default-avatar.png']
        );
        console.log('✅ Создан мастер');
    }
    
    // Проверяем и добавляем тестового пользователя
    const userExists = await get('SELECT id FROM users WHERE email = $1', ['user@example.com']);
    if (!userExists) {
        const hashedUser = await bcrypt.hash('user123', 10);
        await run(
            `INSERT INTO users (name, email, password, role, avatar) VALUES ($1, $2, $3, $4, $5)`,
            ['Тестовый Пользователь', 'user@example.com', hashedUser, 'user', '/uploads/default-avatar.png']
        );
        console.log('✅ Создан тестовый пользователь');
    }
    
    // Добавляем услуги
    const servicesCount = await get('SELECT COUNT(*) as count FROM services');
    if (parseInt(servicesCount.count) === 0) {
        await run(`INSERT INTO services (name, description, price) VALUES ($1, $2, $3)`, 
            ['Ремонт холодильников', 'Диагностика и ремонт любых холодильников', 1500]);
        await run(`INSERT INTO services (name, description, price) VALUES ($1, $2, $3)`, 
            ['Ремонт стиральных машин', 'Быстрый ремонт стиральных машин', 1800]);
        await run(`INSERT INTO services (name, description, price) VALUES ($1, $2, $3)`, 
            ['Ремонт телевизоров', 'Ремонт LED, LCD, OLED телевизоров', 1200]);
        console.log('✅ Добавлены услуги');
    }
    
    // Добавляем новости
    const newsCount = await get('SELECT COUNT(*) as count FROM news');
    if (parseInt(newsCount.count) === 0) {
        await run(`INSERT INTO news (title, content) VALUES ($1, $2)`,
            ['🎉 Добро пожаловать в Эксперт Сервис!', 'Мы рады приветствовать вас на нашем сайте. Здесь вы можете оставить заявку на ремонт бытовой техники, посмотреть наши услуги и цены, а также оставить отзыв.']);
        await run(`INSERT INTO news (title, content) VALUES ($1, $2)`,
            ['🔧 Скидка 20% на ремонт холодильников', 'Только до конца месяца действует скидка 20% на ремонт холодильников всех марок. Успейте записаться!']);
        console.log('✅ Добавлены новости');
    }
    
    // Добавляем вакансии
    const vacanciesCount = await get('SELECT COUNT(*) as count FROM vacancies');
    if (parseInt(vacanciesCount.count) === 0) {
        await run(`INSERT INTO vacancies (title, description, requirements, salary) VALUES ($1, $2, $3, $4)`,
            ['Мастер по ремонту холодильников', 'Требуется опытный мастер', 'Опыт от 1 года', 'от 50 000 руб.']);
        await run(`INSERT INTO vacancies (title, description, requirements, salary) VALUES ($1, $2, $3, $4)`,
            ['Мастер по ремонту стиральных машин', 'Ищем специалиста', 'Опыт от 1 года', 'от 45 000 руб.']);
        console.log('✅ Добавлены вакансии');
    }
    
    console.log('✅ База данных готова!');
}

// ============================================
// НАСТРОЙКА ЗАГРУЗКИ ФАЙЛОВ
// ============================================
const uploadDir = path.join(__dirname, 'public/uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'public/uploads/');
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, 'img-' + uniqueSuffix + ext);
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|gif|webp/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        if (mimetype && extname) {
            return cb(null, true);
        }
        cb(new Error('Только изображения'));
    }
});

// MIDDLEWARE
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
    secret: process.env.SESSION_SECRET || 'expert-service-secret',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 7 * 24 * 60 * 60 * 1000 }
}));

function isAuthenticated(req, res, next) {
    if (req.session.userId) return next();
    res.status(401).json({ error: 'Не авторизован' });
}

function isAdmin(req, res, next) {
    if (req.session.userId && req.session.role === 'admin') return next();
    res.status(403).json({ error: 'Доступ запрещён' });
}

function isMaster(req, res, next) {
    if (req.session.userId && (req.session.role === 'master' || req.session.role === 'admin')) return next();
    res.status(403).json({ error: 'Доступ запрещён' });
}

// GigaChat AI
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const https = require('https');
const agent = new https.Agent({ rejectUnauthorized: false });

let gigachatToken = null;
let tokenExpiresAt = null;

async function getGigaChatToken() {
    if (gigachatToken && tokenExpiresAt && Date.now() < tokenExpiresAt) {
        return gigachatToken;
    }
    
    try {
        const authKey = process.env.GIGACHAT_AUTH_KEY;
        if (!authKey) return null;
        
        const response = await axios.post('https://ngw.devices.sberbank.ru:9443/api/v2/oauth', 
            'scope=GIGACHAT_API_PERS', {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Accept': 'application/json',
                    'RqUID': crypto.randomUUID(),
                    'Authorization': `Basic ${authKey}`
                },
                timeout: 10000,
                httpsAgent: agent
            }
        );
        
        gigachatToken = response.data.access_token;
        tokenExpiresAt = Date.now() + 25 * 60 * 1000;
        console.log('✅ GigaChat токен получен');
        return gigachatToken;
    } catch (error) {
        console.error('❌ GigaChat token error:', error.message);
        return null;
    }
}

async function askGigaChat(message) {
    try {
        const token = await getGigaChatToken();
        if (!token) return null;
        
        const response = await axios.post('https://gigachat.devices.sberbank.ru/api/v1/chat/completions', {
            model: "GigaChat",
            messages: [
                {
                    role: "system",
                    content: `Ты - дружелюбный AI помощник сервисного центра "Эксперт Сервис" в Оренбурге.
Отвечай на русском языке вежливо и с эмодзи.
Цены: ремонт холодильников от 1500₽, стиральных машин от 1800₽, телевизоров от 1200₽.
Контакты: +7 (3532) 61-11-38, +7 (3532) 22-06-66
Режим работы: ПН-ПТ 10:00-19:00, СБ 10:00-15:00`
                },
                {
                    role: "user",
                    content: message
                }
            ],
            temperature: 0.7,
            max_tokens: 500
        }, {
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            timeout: 15000,
            httpsAgent: agent
        });
        
        return response.data.choices[0].message.content;
    } catch (error) {
        console.error('❌ GigaChat error:', error.message);
        return null;
    }
}

function getFallbackResponse(message) {
    const m = message.toLowerCase();
    
    if (m.match(/привет|здравствуй|добрый день|hi|hello/i)) {
        return '👋 Здравствуйте! Я AI помощник сервисного центра "Эксперт Сервис". Чем могу помочь? 😊';
    }
    
    if (m.includes('цен') || m.includes('стоит') || m.includes('сколько')) {
        if (m.includes('холодильник')) return '💰 Ремонт холодильников от 1500₽. Бесплатная диагностика!';
        if (m.includes('стиральн')) return '💰 Ремонт стиральных машин от 1800₽. Бесплатная диагностика!';
        return '💰 Позвоните для точной цены: +7 (3532) 61-11-38';
    }
    
    if (m.includes('телефон')) {
        return '📞 Наши телефоны: +7 (3532) 61-11-38, +7 (3532) 22-06-66';
    }
    
    if (m.includes('адрес')) {
        return '📍 г. Оренбург, ул. Терешкова, 134а';
    }
    
    if (m.includes('работ')) {
        return '🕒 ПН-ПТ 10:00-19:00, СБ 10:00-15:00';
    }
    
    return '🤔 Задайте вопрос про ремонт техники, цены или контакты! 😊';
}

app.post('/api/chat', async (req, res) => {
    const { message } = req.body;
    if (!message) return res.status(400).json({ error: 'Сообщение не может быть пустым' });
    
    console.log('📨 Вопрос:', message);
    
    let aiResponse = await askGigaChat(message);
    if (!aiResponse) {
        console.log('⚠️ GigaChat не ответил, используем fallback');
        aiResponse = getFallbackResponse(message);
    }
    
    res.json({ response: aiResponse });
});

// AUTH ROUTES
app.post('/api/register', async (req, res) => {
    const { name, email, password, role = 'user' } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'Все поля обязательны' });
    
    const existing = await get('SELECT id FROM users WHERE email = $1', [email]);
    if (existing) return res.status(400).json({ error: 'Email уже существует' });
    
    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await run(
        'INSERT INTO users (name, email, password, role, avatar) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [name, email, hashedPassword, role, null]
    );
    res.json({ id: result.lastID, message: 'Регистрация успешна' });
});

app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;
    
    const user = await get('SELECT * FROM users WHERE email = $1', [email]);
    if (!user) return res.status(401).json({ error: 'Неверный email или пароль' });
    
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(401).json({ error: 'Неверный email или пароль' });
    
    req.session.userId = user.id;
    req.session.role = user.role;
    req.session.userName = user.name;
    
    res.json({ role: user.role, name: user.name, avatar: user.avatar || '/uploads/default-avatar.png' });
});

app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ message: 'Выход выполнен' });
});

app.get('/api/me', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Не авторизован' });
    
    const user = await get('SELECT id, name, email, role, avatar FROM users WHERE id = $1', [req.session.userId]);
    if (!user) return res.status(404).json({ error: 'Пользователь не найден' });
    res.json({ ...user, password: undefined });
});

app.put('/api/profile', isAuthenticated, upload.single('avatar'), async (req, res) => {
    const { name, currentPassword, newPassword } = req.body;
    const userId = req.session.userId;
    
    const user = await get('SELECT * FROM users WHERE id = $1', [userId]);
    if (!user) return res.status(404).json({ error: 'Пользователь не найден' });
    
    let updates = {};
    let updateFields = [];
    let updateValues = [];
    
    if (name && name !== user.name) {
        updateFields.push('name = $1');
        updateValues.push(name);
        req.session.userName = name;
    }
    
    if (currentPassword && newPassword) {
        const valid = await bcrypt.compare(currentPassword, user.password);
        if (!valid) return res.status(400).json({ error: 'Текущий пароль неверен' });
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        updateFields.push('password = $' + (updateValues.length + 1));
        updateValues.push(hashedPassword);
    }
    
    if (req.file) {
        updateFields.push('avatar = $' + (updateValues.length + 1));
        updateValues.push('/uploads/' + req.file.filename);
    }
    
    if (updateFields.length > 0) {
        updateValues.push(userId);
        await pool.query(
            `UPDATE users SET ${updateFields.join(', ')} WHERE id = $${updateValues.length}`,
            updateValues
        );
    }
    
    const updatedUser = await get('SELECT id, name, email, role, avatar FROM users WHERE id = $1', [userId]);
    res.json({ ...updatedUser, password: undefined });
});

// REQUESTS
app.post('/api/requests', isAuthenticated, async (req, res) => {
    const { name, phone, service, description, address, date } = req.body;
    if (!name || !phone || !service) return res.status(400).json({ error: 'Заполните обязательные поля' });
    
    const result = await run(
        `INSERT INTO requests (user_id, name, phone, service, description, address, preferred_date, status) 
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [req.session.userId, name, phone, service, description || '', address || '', date || '', 'new']
    );
    res.json({ id: result.lastID, message: 'Заявка успешно отправлена!' });
});

app.get('/api/requests', isAuthenticated, async (req, res) => {
    const userId = req.session.userId;
    const role = req.session.role;
    
    let sql = `
        SELECT r.*, u.name as user_name 
        FROM requests r
        LEFT JOIN users u ON r.user_id = u.id
    `;
    let params = [];
    
    if (role === 'user') {
        sql += ' WHERE r.user_id = $1';
        params.push(userId);
    }
    
    sql += ' ORDER BY r.created_at DESC';
    
    const rows = await query(sql, params);
    res.json(rows);
});

app.put('/api/requests/:id/status', isMaster, async (req, res) => {
    const { status } = req.body;
    const requestId = req.params.id;
    
    const validStatuses = ['new', 'in_progress', 'completed', 'cancelled'];
    if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: 'Неверный статус' });
    }
    
    await pool.query('UPDATE requests SET status = $1 WHERE id = $2', [status, requestId]);
    res.json({ message: 'Статус обновлён' });
});

// REVIEWS
app.get('/api/reviews', async (req, res) => {
    const rows = await query('SELECT * FROM reviews ORDER BY created_at DESC');
    res.json(rows);
});

app.post('/api/reviews', isAuthenticated, async (req, res) => {
    const { rating, comment } = req.body;
    if (!comment) return res.status(400).json({ error: 'Напишите отзыв' });
    
    const result = await run(
        'INSERT INTO reviews (user_id, user_name, rating, comment) VALUES ($1, $2, $3, $4) RETURNING id',
        [req.session.userId, req.session.userName, rating || 5, comment]
    );
    res.json({ id: result.lastID, message: 'Спасибо за отзыв!' });
});

app.put('/api/reviews/:id/response', isMaster, async (req, res) => {
    const { response } = req.body;
    const reviewId = req.params.id;
    
    await pool.query('UPDATE reviews SET master_response = $1 WHERE id = $2', [response, reviewId]);
    res.json({ message: 'Ответ добавлен' });
});

// SERVICES
app.get('/api/services', async (req, res) => {
    const rows = await query('SELECT * FROM services ORDER BY id');
    res.json(rows);
});

app.get('/api/news', async (req, res) => {
    const rows = await query('SELECT * FROM news ORDER BY created_at DESC');
    res.json(rows);
});

app.get('/api/vacancies', async (req, res) => {
    const rows = await query('SELECT * FROM vacancies ORDER BY created_at DESC');
    res.json(rows);
});

app.get('/api/photos', async (req, res) => {
    const rows = await query('SELECT * FROM photos ORDER BY created_at DESC');
    res.json(rows);
});

// ADMIN ROUTES
app.get('/api/admin/users', isAdmin, async (req, res) => {
    const rows = await query('SELECT id, name, email, role, avatar, created_at FROM users');
    res.json(rows.map(u => ({ ...u, password: undefined })));
});

app.put('/api/admin/users/:id/role', isAdmin, async (req, res) => {
    const { role } = req.body;
    const userId = parseInt(req.params.id);
    if (!['admin', 'master', 'user'].includes(role)) {
        return res.status(400).json({ error: 'Неверная роль' });
    }
    await pool.query('UPDATE users SET role = $1 WHERE id = $2', [role, userId]);
    res.json({ message: 'Роль обновлена' });
});

app.delete('/api/admin/users/:id', isAdmin, async (req, res) => {
    const userId = parseInt(req.params.id);
    if (userId === req.session.userId) {
        return res.status(400).json({ error: 'Нельзя удалить самого себя' });
    }
    await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    res.json({ message: 'Пользователь удалён' });
});

// ADMIN SERVICES
app.post('/api/admin/services', isAdmin, upload.single('image'), async (req, res) => {
    const { name, description, price } = req.body;
    if (!name) return res.status(400).json({ error: 'Название обязательно' });
    
    const result = await run(
        'INSERT INTO services (name, description, price, image) VALUES ($1, $2, $3, $4) RETURNING id',
        [name, description || '', parseFloat(price) || 0, req.file ? '/uploads/' + req.file.filename : null]
    );
    res.json({ id: result.lastID, message: 'Услуга добавлена' });
});

app.put('/api/admin/services/:id', isAdmin, upload.single('image'), async (req, res) => {
    const { name, description, price } = req.body;
    const id = req.params.id;
    const image = req.file ? '/uploads/' + req.file.filename : null;
    
    let sql = 'UPDATE services SET name = $1, description = $2, price = $3';
    let params = [name, description || '', parseFloat(price) || 0];
    if (image) {
        sql += ', image = $4 WHERE id = $5';
        params.push(image, id);
    } else {
        sql += ' WHERE id = $4';
        params.push(id);
    }
    await pool.query(sql, params);
    res.json({ message: 'Услуга обновлена' });
});

app.delete('/api/admin/services/:id', isAdmin, async (req, res) => {
    await pool.query('DELETE FROM services WHERE id = $1', [req.params.id]);
    res.json({ message: 'Услуга удалена' });
});

// ADMIN NEWS
app.post('/api/admin/news', isAdmin, async (req, res) => {
    const { title, content } = req.body;
    if (!title || !content) return res.status(400).json({ error: 'Заголовок и содержание обязательны' });
    
    const result = await run('INSERT INTO news (title, content) VALUES ($1, $2) RETURNING id', [title, content]);
    res.json({ id: result.lastID, message: 'Новость добавлена' });
});

app.delete('/api/admin/news/:id', isAdmin, async (req, res) => {
    await pool.query('DELETE FROM news WHERE id = $1', [req.params.id]);
    res.json({ message: 'Новость удалена' });
});

// ADMIN VACANCIES
app.post('/api/admin/vacancies', isAdmin, async (req, res) => {
    const { title, description, requirements, salary } = req.body;
    if (!title || !description) return res.status(400).json({ error: 'Название и описание обязательны' });
    
    const result = await run(
        'INSERT INTO vacancies (title, description, requirements, salary) VALUES ($1, $2, $3, $4) RETURNING id',
        [title, description, requirements || '', salary || 'договорная']
    );
    res.json({ id: result.lastID, message: 'Вакансия добавлена' });
});

app.delete('/api/admin/vacancies/:id', isAdmin, async (req, res) => {
    await pool.query('DELETE FROM vacancies WHERE id = $1', [req.params.id]);
    res.json({ message: 'Вакансия удалена' });
});

// ADMIN PHOTOS
app.post('/api/admin/photos', isAdmin, upload.single('image'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Изображение обязательно' });
    
    const result = await run('INSERT INTO photos (title, image) VALUES ($1, $2) RETURNING id', [req.body.title || '', '/uploads/' + req.file.filename]);
    res.json({ id: result.lastID, message: 'Фото добавлено' });
});

app.delete('/api/admin/photos/:id', isAdmin, async (req, res) => {
    await pool.query('DELETE FROM photos WHERE id = $1', [req.params.id]);
    res.json({ message: 'Фото удалено' });
});

app.put('/api/admin/photos/:id', isAdmin, async (req, res) => {
    await pool.query('UPDATE photos SET title = $1 WHERE id = $2', [req.body.title, req.params.id]);
    res.json({ message: 'Название обновлено' });
});

app.get('/admin/dashboard', (req, res) => {
    if (!req.session.userId || req.session.role !== 'admin') {
        return res.redirect('/login.html');
    }
    res.sendFile(path.join(__dirname, 'public/admin-dashboard.html'));
});

app.get('/master/dashboard', (req, res) => {
    if (!req.session.userId || (req.session.role !== 'master' && req.session.role !== 'admin')) {
        return res.redirect('/login.html');
    }
    res.sendFile(path.join(__dirname, 'public/master-dashboard.html'));
});

// ЗАПУСК
app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀 Сервер запущен на порту ${PORT}`);
    console.log('\n📝 Учётные данные:');
    console.log('   👑 Администратор: admin@example.com / admin123');
    console.log('   🔧 Мастер: master@example.com / master123');
    console.log('   👤 Пользователь: user@example.com / user123');
    console.log('\n🤖 AI-помощник (GigaChat) запущен\n');
});