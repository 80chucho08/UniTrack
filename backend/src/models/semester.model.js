const { pool } = require("../config/db");


const getSemestersByUser = async (id) => {
    const query = (`SELECT S.id, S.name 
                    FROM users U 
                    JOIN semesters S
                        ON U.id = S.user_id
                    WHERE U.id = ?`);
    const [rows] = await pool.execute(query, [id]);

    return rows;
}

const AddSemester = async (userId, name, period) => {

    const query = `
        INSERT INTO semesters (user_id, name, period, created_at)
        VALUES (?, ?, ?, NOW())
    `;

    const [result] = await pool.execute(
        query,
        [userId, name, period]
    );

    return result.insertId;
};

// Autorización: antes de colgar algo de un semestre, comprobar que es del usuario
const semesterBelongsToUser = async (userId, semesterId) => {
    const query = `SELECT id FROM semesters WHERE id = ? AND user_id = ?`;
    const [rows] = await pool.execute(query, [semesterId, userId]);
    return rows.length > 0;
};

module.exports = { getSemestersByUser, AddSemester, semesterBelongsToUser };