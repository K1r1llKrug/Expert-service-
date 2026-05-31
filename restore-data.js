const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const path = require('path');

const db = new sqlite3.Database('./service.db');

async function restoreData() {
    console.log('🔄 Восстановление данных...');
    
    // Пользователи
    const hashedAdmin = await bcrypt.hash('admin123', 10);
    const hashedMaster = await bcrypt.hash('master123', 10);
    const hashedUser = await bcrypt.hash('user123', 10);
    
    db.run(`INSERT OR IGNORE INTO users (id, name, email, password, role, avatar) VALUES 
        (1, 'Администратор', 'admin@example.com', '${hashedAdmin}', 'admin', '/uploads/default-avatar.png'),
        (2, 'Иван Мастеров', 'master@example.com', '${hashedMaster}', 'master', '/uploads/default-avatar.png'),
        (3, 'Тестовый Пользователь', 'user@example.com', '${hashedUser}', 'user', '/uploads/default-avatar.png')`);
    
    // Услуги
    db.run(`INSERT OR IGNORE INTO services (id, name, description, price) VALUES 
        (1, 'Ремонт холодильников', 'Диагностика и ремонт любых холодильников', 1500),
        (2, 'Ремонт стиральных машин', 'Быстрый ремонт стиральных машин на дому', 1800),
        (3, 'Ремонт телевизоров', 'Ремонт LED, LCD, OLED телевизоров', 1200),
        (4, 'Ремонт кофемашин', 'Ремонт кофемашин любых брендов', 1000)`);
    
    // Отзывы
    db.run(`INSERT OR IGNORE INTO reviews (id, user_name, rating, comment) VALUES 
        (1, 'Алексей', 5, 'Отличный сервис! Быстро починили холодильник. Рекомендую!'),
        (2, 'Мария', 5, 'Мастер приехал вовремя, всё сделал качественно. Спасибо!'),
        (3, 'Дмитрий', 4, 'Хороший сервис, но пришлось подождать мастера. В целом доволен.'),
        (4, 'Елена', 5, 'Профессионалы своего дела! Отремонтировали стиральную машину за час.')`);
    
    // Новости
    db.run(`INSERT OR IGNORE INTO news (id, title, content) VALUES 
        (1, '🎉 Новый сервисный центр открылся!', 'Мы рады сообщить об открытии нового сервисного центра в центре города. Ждем вас ежедневно с 9:00 до 21:00.'),
        (2, '🔥 Скидка 20% на ремонт холодильников', 'Только в июне действует специальное предложение - скидка 20% на ремонт холодильников всех марок. Успейте воспользоваться!'),
        (3, '👨‍🔧 Набор мастеров по ремонту бытовой техники', 'Приглашаем опытных мастеров по ремонту бытовой техники. Достойная зарплата, официальное оформление.')`);
    
    // Вакансии
    db.run(`INSERT OR IGNORE INTO vacancies (id, title, description, requirements, salary) VALUES 
        (1, 'Мастер по ремонту холодильников', 'Требуется опытный мастер по ремонту холодильников', 'Опыт работы от 1 года, знание электроники', 'от 50 000 руб.'),
        (2, 'Мастер по ремонту стиральных машин', 'В штат требуется специалист по ремонту стиральных машин', 'Опыт работы от 1 года', 'от 45 000 руб.'),
        (3, 'Администратор сервисного центра', 'Прием заявок, работа с клиентами', 'Коммуникабельность, знание ПК', '35 000 руб.')`);
    
    // Фото для галереи
    db.run(`INSERT OR IGNORE INTO photos (id, title, image) VALUES 
        (1, 'Наш сервисный центр', '/uploads/gallery/service-center.jpg'),
        (2, 'Ремонт холодильника', '/uploads/gallery/fridge-repair.jpg'),
        (3, 'Ремонт стиральной машины', '/uploads/gallery/washer-repair.jpg')`);
    
    console.log('✅ Данные восстановлены!');
    
    // Проверка
    db.get("SELECT COUNT(*) as count FROM users", (err, row) => {
        console.log(`👥 Пользователей: ${row.count}`);
    });
    db.get("SELECT COUNT(*) as count FROM services", (err, row) => {
        console.log(`🔧 Услуг: ${row.count}`);
    });
    db.get("SELECT COUNT(*) as count FROM reviews", (err, row) => {
        console.log(`⭐ Отзывов: ${row.count}`);
    });
    
    db.close();
}

restoreData();