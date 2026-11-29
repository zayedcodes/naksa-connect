CREATE DATABASE IF NOT EXISTS naksa_connect CHARACTER SET utf8mb4;
USE naksa_connect;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('ADMIN','MEMBER','APPLICANT') NOT NULL DEFAULT 'APPLICANT',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE membership_applications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  dob DATE NOT NULL,
  student_id VARCHAR(50) NOT NULL,
  ssc_batch VARCHAR(20), hsc_batch VARCHAR(20),
  phone VARCHAR(30) NOT NULL,
  current_address VARCHAR(255) NOT NULL,
  permanent_address VARCHAR(255) NOT NULL,
  status ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
  reviewed_by INT NULL, reviewed_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL, description TEXT, location VARCHAR(200),
  starts_at DATETIME NOT NULL, created_by INT NOT NULL,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE elections (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(200) NOT NULL, position VARCHAR(100) NOT NULL, description TEXT,
  state ENUM('DRAFT','OPEN','CLOSED') NOT NULL DEFAULT 'DRAFT',
  result_mode ENUM('LIVE','DELAYED') NOT NULL DEFAULT 'DELAYED',
  cec_user_id INT NOT NULL, created_by INT NOT NULL,
  opened_at DATETIME NULL, closed_at DATETIME NULL, finalized_at DATETIME NULL,
  FOREIGN KEY (cec_user_id) REFERENCES users(id)
);

CREATE TABLE election_commissioners (
  election_id INT NOT NULL, user_id INT NOT NULL,
  PRIMARY KEY (election_id, user_id),
  FOREIGN KEY (election_id) REFERENCES elections(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE candidates (
  id INT AUTO_INCREMENT PRIMARY KEY,
  election_id INT NOT NULL, name VARCHAR(150) NOT NULL,
  photo_url VARCHAR(255), ssc_batch VARCHAR(20), hsc_batch VARCHAR(20),
  FOREIGN KEY (election_id) REFERENCES elections(id)
);

-- SECRET BALLOT: "who voted" and "what was chosen" live in separate tables with no link.
-- The composite PRIMARY KEY is the database-level guarantee of one vote per member per election.
CREATE TABLE voter_participation (
  election_id INT NOT NULL, user_id INT NOT NULL,
  PRIMARY KEY (election_id, user_id),
  FOREIGN KEY (election_id) REFERENCES elections(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE ballots (
  id INT AUTO_INCREMENT PRIMARY KEY,
  election_id INT NOT NULL, candidate_id INT NOT NULL,
  FOREIGN KEY (election_id) REFERENCES elections(id),
  FOREIGN KEY (candidate_id) REFERENCES candidates(id)
);

CREATE TABLE audit_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  actor_id INT NOT NULL, action VARCHAR(60) NOT NULL, election_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
