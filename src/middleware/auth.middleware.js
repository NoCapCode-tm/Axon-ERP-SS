
import jwt from "jsonwebtoken";
import { Apierror } from "../utils/Apierror.js";
import { pool } from "../database/dbconnect.js";
import { asynchandler } from "../utils/Asynchandler.js";

const verifyjwt = asynchandler(async (req, res, next) => {

    const token =
        req.cookies?.Token ||
        req.headers?.authorization?.replace("Bearer ", "");

    if (!token) {
        throw new Apierror(401, "Access token missing");
    }

    let decoded;

    try {
        decoded = jwt.verify(token, process.env.TOKEN);
    } catch (error) {
        throw new Apierror(401, "Invalid or expired token");
    }

    if (!decoded?.id || !decoded?.code) {
        throw new Apierror(401, "Invalid token payload");
    }

    const result = await pool.query(
        `SELECT * FROM SCHOOL
         WHERE school_id = $1 AND school_code = $2`,
        [decoded.id, decoded.code]
    );

    if (result.rows.length === 0) {
        throw new Apierror(401, "School not found");
    }

    const verifiedSchool = result.rows[0];

    if (verifiedSchool.status !== "Active") {
        throw new Apierror(403, "Your school account is not active");
    }

    const { school_password, ...schoolData } = verifiedSchool;

    req.user = schoolData;

    next();
});

export { verifyjwt };
