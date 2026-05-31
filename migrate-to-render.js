const sqlite3 = require('sqlite3').verbose();
const { Pool } = require('pg');
const path = require('path');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// Подключение к SQLite (ваша локальная БД)
const sqliteDb = new sqlite3.Database(path.join(__dirname, 'service.db'));

// Подключение к PostgreSQL на Render
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

async function migrate() {
    console.log('🚀 Начинаем перенос данных из SQLite в PostgreSQL...\n');
    
    try {
        // 1. Перенос пользователей
        const users = await new Promise((resolve) => {
            sqliteDb.all('SELECT * FROM users', (err, rows) => resolve(rows || []));
        });
        
        for (const user of users) {
            await pool.query(`
                INSERT INTO users (id, name, email, password, role, avatar, created_at)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                ON CONFLICT (id) DO NOTHING
            `, [user.id, user.name, user.email, user.password, user.role, user.avatar, user.created_at]);
        }
        console.log(`✅ Перенесено ${users.length} пользователей`);
        
        // 2. Перенос услуг
        const services = await new Promise((resolve) => {
            sqliteDb.all('SELECT * FROM services', (err, rows) => resolve(rows || []));
        });
        
        for (const service of services) {
            await pool.query(`
                INSERT INTO services (id, name, description, price, image, created_at)
                VALUES ($1, $2, $3, $4, $5, $6)
                ON CONFLICT (id) DO NOTHING
            `, [service.id, service.name, service.description, service.price, service.image, service.created_at]);
        }
        console.log(`✅ Перенесено ${services.length} услуг`);
        
        // 3. Перенос заявок
        const requests = await new Promise((resolve) => {
            sqliteDb.all('SELECT * FROM requests', (err, rows) => resolve(rows || []));
        });
        
        for (const req of requests) {
            await pool.query(`
                INSERT INTO requests (id, user_id, name, phone, service, description, address, preferred_date, status, created_at)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                ON CONFLICT (id) DO NOTHING
            `, [req.id, req.user_id, req.name, req.phone, req.service, req.description, req.address, req.preferred_date, req.status, req.created_at]);
        }
        console.log(`✅ Перенесено ${requests.length} заявок`);
        
        // 4. Перенос отзывов
        const reviews = await new Promise((resolve) => {
            sqliteDb.all('SELECT * FROM reviews', (err, rows) => resolve(rows || []));
        });
        
        for (const review of reviews) {
            await pool.query(`
                INSERT INTO reviews (id, user_id, user_name, rating, comment, master_response, created_at)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                ON CONFLICT (id) DO NOTHING
            `, [review.id, review.user_id, review.user_name, review.rating, review.comment, review.master_response, review.created_at]);
        }
        console.log(`✅ Перенесено ${reviews.length} отзывов`);
        
        // 5. Перенос новостей
        const news = await new Promise((resolve) => {
            sqliteDb.all('SELECT * FROM news', (err, rows) => resolve(rows || []));
        });
        
        for (const item of news) {
            await pool.query(`
                INSERT INTO news (id, title, content, image, created_at)
                VALUES ($1, $2, $3, $4, $5)
                ON CONFLICT (id) DO NOTHING
            `, [item.id, item.title, item.content, item.image, item.created_at]);
        }
        console.log(`✅ Перенесено ${news.length} новостей`);
        
        // 6. Перенос вакансий
        const vacancies = await new Promise((resolve) => {
            sqliteDb.all('SELECT * FROM vacancies', (err, rows) => resolve(rows || []));
        });
        
        for (const vacancy of vacancies) {
            await pool.query(`
                INSERT INTO vacancies (id, title, description, requirements, salary, created_at)
                VALUES ($1, $2, $3, $4, $5, $6)
                ON CONFLICT (id) DO NOTHING
            `, [vacancy.id, vacancy.title, vacancy.description, vacancy.requirements, vacancy.salary, vacancy.created_at]);
        }
        console.log(`✅ Перенесено ${vacancies.length} вакансий`);
        
        // 7. Перенос фото
        const photos = await new Promise((resolve) => {
            sqliteDb.all('SELECT * FROM photos', (err, rows) => resolve(rows || []));
        });
        
        for (const photo of photos) {
            await pool.query(`
                INSERT INTO photos (id, title, image, created_at)
                VALUES ($1, $2, $3, $4)
                ON CONFLICT (id) DO NOTHING
            `, [photo.id, photo.title, photo.image, photo.created_at]);
        }
        console.log(`✅ Перенесено ${photos.length} фото`);
        
        console.log('\n🎉 МИГРАЦИЯ ЗАВЕРШЕНА!');
        console.log(`📊 Итог: ${users.length} пользователей, ${services.length} услуг, ${requests.length} заявок, ${reviews.length} отзывов`);
        
    } catch (err) {
        console.error('❌ Ошибка:', err);
    } finally {
        sqliteDb.close();
        await pool.end();
    }
}

migrate();