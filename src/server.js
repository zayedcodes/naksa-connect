require('dotenv').config();
const { createApp } = require('./app');
const { createMysqlRepository } = require('./repositories/mysqlRepository');
const { createMailer } = require('./mailer');

const config = process.env;
const app = createApp({ repo: createMysqlRepository(config), mailer: createMailer(config), config });
app.listen(config.PORT || 3000, () => console.log(`NAKSA Connect running on port ${config.PORT || 3000}`));
