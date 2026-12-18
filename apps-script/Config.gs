// Kaalnadai Bazar on Google Apps Script.
// Every .gs file in this project shares one global scope. Names that end with an underscore
// are private: Google does not let a web page call them. Only `api` and `doGet` are public.

var DAY_MS_ = 86400000;
var USER_SESSION_MS_ = 30 * DAY_MS_;
var ADMIN_SESSION_MS_ = 12 * 3600000;
var LOCK_AFTER_WRONG_ = 5;          // wrong passwords for one mobile number
var ADMIN_LOCK_AFTER_WRONG_ = 10;   // wrong admin passwords
var RESET_DAYS_ = 3;
var DEFAULT_ADMIN_MOBILE_ = '7601915355';

// One Sheet tab per table. Every column is stored as plain text, so a name such as "=1+1"
// can never run as a formula. "int" columns are turned back into numbers when read.
var SCHEMA_ = {
  Accounts: [['mobile', 'text'], ['pin_hash', 'text'], ['token_version', 'int'], ['wrong_n', 'int'], ['wrong_until', 'text'], ['created_at', 'text']],
  Resets: [['mobile', 'text'], ['pin_hash', 'text'], ['code', 'text'], ['created_at', 'text']],
  Listings: [['id', 'int'], ['seller_name', 'text'], ['mobile', 'text'], ['village', 'text'], ['district', 'text'], ['state', 'text'],
    ['pincode', 'text'], ['landmark', 'text'], ['lat', 'text'], ['lon', 'text'], ['category', 'text'], ['breed', 'text'], ['age', 'text'],
    ['details', 'text'], ['price', 'int'], ['sale_price', 'int'], ['seller_agreed', 'int'], ['weight', 'int'], ['sex', 'text'], ['milk', 'int'],
    ['calvings', 'int'], ['pregnant', 'int'], ['vaccinated', 'int'], ['teeth', 'text'], ['status', 'text'], ['video_file_id', 'text'], ['created_at', 'text']],
  Photos: [['id', 'int'], ['listing_id', 'int'], ['file_id', 'text'], ['created_at', 'text']],
  Enquiries: [['id', 'int'], ['listing_id', 'int'], ['buyer_name', 'text'], ['mobile', 'text'], ['offer', 'int'], ['transport', 'int'],
    ['place', 'text'], ['status', 'text'], ['notes', 'text'], ['agreed_price', 'int'], ['created_at', 'text']],
  Chats: [['id', 'int'], ['listing_id', 'int'], ['enquiry_id', 'int'], ['sender', 'text'], ['text', 'text'], ['price', 'int'], ['created_at', 'text']],
  Sales: [['id', 'int'], ['listing_id', 'int'], ['enquiry_id', 'int'], ['price', 'int'], ['commission', 'int'], ['transport_charge', 'int'], ['created_at', 'text']]
};
