import { pool } from "../database/dbconnect.js";
import { Apierror } from "../utils/Apierror.js";
import { Apiresponse } from "../utils/Apiresponse.js";
import { asynchandler } from "../utils/Asynchandler.js";
import bcrypt from "bcrypt"
import { generateAccessToken } from "../utils/Tokengenerate.utils.js";
import crypto from "crypto";
import { uploadToCloudinary } from "../utils/cloudinary.utils.js";


export const schooladminlogin = asynchandler(async(req,res)=>{
    const {code , password} = req.body

    if(!code || !password){
        throw new Apierror(400,"Please fill all the required fields")
    }

    const existinguser = await pool.query('SELECT * FROM SCHOOL WHERE school_code = $1',[code]);
    if(existinguser.rows.length < 1){
       throw new Apierror(404,"School not present")
    }

    const passwordcorrect = bcrypt.compare(existinguser.rows[0].school_password , password)
    if(!passwordcorrect){
       throw new Apierror(401,"Incorrect Password")
    }
  //token waala kaam baaki  hai
  const accessToken =  generateAccessToken(existinguser.rows[0])
   
   
    const cookieOptions = {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 24 * 60 * 60 * 1000,
        path: "/",
    };

    return res
        .status(200)
        .cookie("Token", accessToken, cookieOptions)
        .json(
            new Apiresponse(
                200,
                "Logged in Successfully",
                existinguser.rows[0]
            )
        );
})
export const getacademicyear = asynchandler(async(req,res)=>{
  const school = req.user
  if(!school){
    throw new Apierror(401,"School not Authorized")
  }

  const year = await pool.query('SELECT * FROM ACADEMIC_YEAR WHERE school_id = $1 AND is_deleted = $2',[school.school_id,false])

  res.status(200)
  .json(new Apiresponse(200,"Academic year added",year.rows))
})

export const createacademicyear = asynchandler(async(req,res)=>{
  const school = req.user
  if(!school){
    throw new Apierror(401,"School not Authorized")
  }


  const {name ,  start , end , active} = req.body

  if(!name || !start || !end || !active){
    throw new Apierror(500,"Please fill all the required fields")
  }

  const year = await pool.query('INSERT INTO ACADEMIC_YEAR (startes_at , end_at ,is_active , academic_year_name , school_id ,is_deleted) VALUES ($1 ,$2 , $3 , $4 ,$5 ,$6) RETURNING *',[start , end , active , name , school.school_id ,false])

  res.status(200)
  .json(new Apiresponse(200,"Academic year added",year.rows[0]))
})

 export const updateacademicyear = asynchandler(async (req, res) => {
  const school = req.user;

  if (!school?.school_id) {
    throw new Apierror(401, "School not Authorized");
  }

  const { id } = req.params;
  const { name, start, end, active } = req.body;

  if (!id) {
    throw new Apierror(400, "Academic year ID is required");
  }

  if (
    !name?.trim() ||
    !start ||
    !end ||
    typeof active !== "boolean"
  ) {
    throw new Apierror(400, "Please fill all the required fields");
  }

  if (new Date(end) <= new Date(start)) {
    throw new Apierror(400, "End date must be after start date");
  }

  const year = await pool.query(
    `UPDATE ACADEMIC_YEAR
     SET startes_at = $1,
         end_at = $2,
         is_active = $3,
         academic_year_name = $4
     WHERE academic_year_id = $5
       AND school_id = $6
       AND is_deleted = false
     RETURNING *`,
    [start, end, active, name.trim(), id, school.school_id]
  );

  if (year.rows.length === 0) {
    throw new Apierror(
      404,
      "Academic year not found or does not belong to this school"
    );
  }

  return res.status(200).json(
    new Apiresponse(
      200,
      "Academic year updated successfully",
      year.rows[0]
    )
  );
});

export const deleteacademicyear = asynchandler(async (req, res) => {
  const school = req.user;

  if (!school?.school_id) {
    throw new Apierror(401, "School not Authorized");
  }

  const { id } = req.params;

  if (!id) {
    throw new Apierror(400, "Academic year ID is required");
  }

  const year = await pool.query(
    `UPDATE ACADEMIC_YEAR
     SET is_deleted = $1
     WHERE academic_year_id = $2
       AND school_id = $3
       AND is_deleted = false
     RETURNING *`,
    [true, id, school.school_id]
  );

  if (year.rows.length === 0) {
    throw new Apierror(404, "Academic year not found or already deleted");
  }

  return res.status(200).json(
    new Apiresponse(
      200,
      "Academic year deleted successfully",
      year.rows[0]
    )
  );
});

export const createclass = asynchandler(async (req, res) => {
    const school = req.user;

    if (!school) {
        throw new Apierror(401, "School not Authorized");
    }

    const { name, max_size } = req.body;

    if (!name || max_size == null || Number(max_size) <= 0) {
        throw new Apierror(400, "Please fill all the required fields");
    }

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const cl = await client.query(
            `INSERT INTO CLASS (
                max_size,
                class_name,
                school_id,
                is_deleted
            )
            VALUES ($1, $2, $3, $4)
            RETURNING *`,
            [max_size, name, school.school_id, false]
        );

        if (cl.rows.length === 0) {
            throw new Apierror(500, "Failed to create a class");
        }

        const newClass = cl.rows[0];

        const mappings = await client.query(
            `INSERT INTO CLASS_SECTION (
                class_id,
                section_id,
                school_id,
                max_capacity
            )
            SELECT
                $1,
                s.section_id,
                $2,
                s.size
            FROM SECTION s
            WHERE s.school_id = $2
            AND s.is_deleted = false
            RETURNING *`,
            [newClass.class_id, school.school_id]
        );

        await client.query("COMMIT");

        res.status(200).json(
            new Apiresponse(
                200,
                "Class Created Successfully",
                {
                    class: newClass,
                    sections: mappings.rows
                }
            )
        );

    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
});

export const createsection = asynchandler(async (req, res) => {
    const school = req.user;

    if (!school) {
        throw new Apierror(401, "School not Authorized");
    }

    const { name, size } = req.body;

    if (!name || size == null || Number(size) <= 0) {
        throw new Apierror(400, "Please fill all the required fields");
    }

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const sec = await client.query(
            `INSERT INTO SECTION (
                section_name,
                school_id,
                size,
                is_deleted
            )
            VALUES ($1, $2, $3, $4)
            RETURNING *`,
            [name, school.school_id, size, false]
        );

        if (sec.rows.length === 0) {
            throw new Apierror(500, "Failed to create a section");
        }

        const newSection = sec.rows[0];

        const mappings = await client.query(
            `INSERT INTO CLASS_SECTION (
                section_id,
                class_id,
                school_id,
                max_capacity
            )
            SELECT
                $1,
                c.class_id,
                $2,
                $3
            FROM CLASS c
            WHERE c.school_id = $2
            AND c.is_deleted = false
            RETURNING *`,
            [newSection.section_id, school.school_id, size]
        );

        await client.query("COMMIT");

        res.status(200).json(
            new Apiresponse(
                200,
                "Section Created Successfully",
                {
                    section: newSection,
                    classes: mappings.rows
                }
            )
        );

    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
});
export const getclass = asynchandler(async(req,res)=>{
  const school = req.user
  if(!school){
    throw new Apierror(401,"School not Authorized")
  }

  const cl = await pool.query('SELECT * FROM CLASS WHERE school_id = $1 AND is_deleted = $2',[school.school_id,false])

  res.status(200)
  .json(new Apiresponse(200,"Class added successfully",cl.rows))
})
export const getsection = asynchandler(async (req, res) => {
  const school = req.user;

  if (!school) throw new Apierror(401, "School not Authorized");

  const sc = await pool.query(
    `SELECT s.*, cs.class_section_id, cs.class_id, c.class_name, cs.max_capacity
     FROM SECTION s
     JOIN CLASS_SECTION cs ON s.section_id = cs.section_id
     JOIN CLASS c ON cs.class_id = c.class_id
     WHERE s.school_id = $1 AND s.is_deleted = false AND c.is_deleted = false`,
    [school.school_id]
  );

  res.status(200).json(
    new Apiresponse(200, "Section Fetched Successfully", sc.rows)
  );
});
export const updateclass = asynchandler(async (req, res) => {
    const school = req.user;

    if (!school) {
        throw new Apierror(401, "School not Authorized");
    }

    const { id } = req.params;
    const { name, max_size } = req.body;

    if (!id || !max_size) {
        throw new Apierror(400, "Valid class ID is required");
    }

    const className = String(name ?? "").trim();
    const maxSize = Number(max_size);

    if (
        !className ||
        maxSize <= 0
    ) {
        throw new Apierror(
            400,
            "Please provide a valid class name and positive maximum size"
        );
    }

    const result = await pool.query(
        `UPDATE CLASS
         SET class_name = $1,
             max_size = $2
         WHERE class_id = $3
           AND school_id = $4
           AND is_deleted = false
         RETURNING *`,
        [className, maxSize, id,school.school_id]
    );

    if (result.rowCount === 0) {
        throw new Apierror(
            404,
            "Class not found or does not belong to this school"
        );
    }

    return res.status(200).json(
        new Apiresponse(
            200,
            "Class updated successfully",
            result.rows[0]
        )
    );
});


export const updatesection = asynchandler(async (req, res) => {
    const school = req.user;

    if (!school) {
        throw new Apierror(401, "School not Authorized");
    }

    const { id } = req.params;
    const { name, size } = req.body;

    if (!id || !size) {
        throw new Apierror(400, "Valid section ID is required");
    }

    if (
        !name ||
        size<= 0
    ) {
        throw new Apierror(
            400,
            "Please provide a valid section name and positive capacity"
        );
    }

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const sectionResult = await client.query(
            `UPDATE SECTION
             SET section_name = $1
             WHERE section_id = $2
               AND school_id = $3
             RETURNING *`,
            [name, id, school.school_id]
        );

        if (sectionResult.rowCount === 0) {
            throw new Apierror(
                404,
                "Section not found or does not belong to this school"
            );
        }

        const capacityResult = await client.query(
            `UPDATE CLASS_SECTION
             SET max_capacity = $1
             WHERE section_id = $2
               AND school_id = $3
             RETURNING class_section_id`,
            [size, id, school.school_id]
        );

        await client.query("COMMIT");

        return res.status(200).json(
            new Apiresponse(
                200,
                "Section updated successfully",
                {
                    section: sectionResult.rows[0],
                    updatedClassSections: capacityResult.rowCount,
                }
            )
        );
    } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
    } finally {
        client.release();
    }
});

export const deleteclass = asynchandler(async(req,res)=>{
  const school = req.user
  if(!school){
    throw new Apierror(401,"School not Authorized")
  }
  const { id } = req.params;

  const cl = await pool.query(
        `UPDATE CLASS
     SET is_deleted = $1
     WHERE class_id = $2
       AND school_id = $3
       AND is_deleted = false
     RETURNING *`,
        [true, id, school.school_id]
    );


  res.status(200)
  .json(new Apiresponse(200,"Academic year deleted",cl.rows[0]))
})
export const deletesection = asynchandler(async(req,res)=>{
  const school = req.user
  if(!school){
    throw new Apierror(401,"School not Authorized")
  }
  const { id } = req.params;

  const sec = await pool.query(
        `UPDATE ACADEMIC_YEAR
         SET is_deleted = $1,
         WHERE section_id = $5
           AND school_id = $6
         RETURNING *`,
        [true, id, school.school_id]
    );


  res.status(200)
  .json(new Apiresponse(200,"Academic year deleted",sec.rows[0]))
})

export const createsubject = asynchandler(async (req, res) => {

    const school = req.user;

    if (!school) {
        throw new Apierror(401, "School not Authorized");
    }

    const { name, classes } = req.body;

    const subjectName = String(name ?? "").trim();

    if (!subjectName || !Array.isArray(classes) || classes.length === 0) {
        throw new Apierror(400, "Please provide subject name and classes");
    }

    // Generate subject code
    const words = subjectName
        .replace(/[^a-zA-Z0-9\s]/g, "")
        .split(/\s+/)
        .filter(Boolean);

    const base_code = words.length > 1
        ? words.map(word => word[0]).join("").toUpperCase()
        : words[0]?.slice(0, 4).toUpperCase() || "";

    if (!base_code) {
        throw new Apierror(400, "Invalid subject name");
    }

    // Ensure classes contains IDs, not complete objects
    const classIds = [...new Set(classes.map(cls =>
        typeof cls === "object" ? cls.class_id : cls
    ).map(String))];

    if (classIds.some(id => !/^\d+$/.test(id))) {
        throw new Apierror(400, "Invalid class IDs");
    }

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        // Check duplicate subject code in same school
        const existingSub = await client.query(
            `SELECT subject_id
             FROM SUBJECT
             WHERE subject_code = $1
             AND school_id = $2
             AND is_deleted = false`,
            [base_code, school.school_id]
        );

        if (existingSub.rows.length > 0) {
            throw new Apierror(400, "Subject already exists");
        }

        // Verify all classes belong to this school
        const classResult = await client.query(
            `SELECT class_id, class_name
             FROM CLASS
             WHERE class_id = ANY($1::BIGINT[])
             AND school_id = $2
             AND is_deleted = false`,
            [classIds, school.school_id]
        );

        if (classResult.rows.length !== classIds.length) {
            throw new Apierror(400, "One or more classes are invalid");
        }

        // Create subject
        const sub = await client.query(
            `INSERT INTO SUBJECT (
                subject_name,
                subject_code,
                school_id,
                is_deleted
            )
            VALUES ($1, $2, $3,$4)
            RETURNING *`,
            [subjectName, base_code, school.school_id,false]
        );

        const subjectId = sub.rows[0].subject_id;

        // Create class-subject mappings
        const mappings = [];

        for (const cls of classResult.rows) {

            const class_sub_code = `${base_code}-0${cls.class_name}`;

            const cl_sub = await client.query(
                `INSERT INTO CLASS_SUBJECT (
                    subject_id,
                    class_id,
                    school_id,
                    class_subject_code
                )
                VALUES ($1, $2, $3, $4)
                RETURNING *`,
                [
                    subjectId,
                    cls.class_id,
                    school.school_id,
                    class_sub_code
                ]
            );

            mappings.push(cl_sub.rows[0]);
        }

        await client.query("COMMIT");

        res.status(200).json(
            new Apiresponse(
                200,
                "Subject added Successfully",
                {
                    subject: sub.rows[0],
                    classes: mappings
                }
            )
        );

    } catch (error) {
        await client.query("ROLLBACK");
        throw error;

    } finally {
        client.release();
    }
});

export const getsubject = asynchandler(async(req,res)=>{
    const school = req.user
  if(!school){
    throw new Apierror(401,"School not Authorized")
  }

  const sub = await pool.query('SELECT * FROM SUBJECT WHERE school_id = $1 AND is_deleted = $2',[school.school_id,false])

  res.status(200)
  .json(new Apiresponse(200,"Subjects Fetched Successfully",sub.rows))
})


export const updatesubject = asynchandler(async (req, res) => {
  const school = req.user;

  if (!school) {
    throw new Apierror(401, "School not Authorized");
  }

  const { subject_id } = req.params;
  const { name, classes } = req.body;

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // 1. Check whether subject exists and belongs to this school
    const existingSubject = await client.query(
      `SELECT * FROM SUBJECT 
       WHERE subject_id = $1 AND school_id = $2`,
      [subject_id, school.school_id]
    );

    if (existingSubject.rows.length === 0) {
      throw new Apierror(404, "Subject not found");
    }

    const subject = existingSubject.rows[0];

    // 2. Generate subject code if name is provided
    let subjectName = subject.subject_name;
    let base_code = subject.subject_code;

    if (name !== undefined) {
      subjectName = String(name).trim();

      if (!subjectName) {
        throw new Apierror(400, "Subject name cannot be empty");
      }

      const words = subjectName
        .replace(/[^a-zA-Z0-9\s]/g, "")
        .split(/\s+/)
        .filter(Boolean);

      base_code =
        words.length > 1
          ? words.map(word => word[0]).join("").toUpperCase()
          : words[0]?.slice(0, 4).toUpperCase() || "";

      if (!base_code) {
        throw new Apierror(400, "Invalid subject name");
      }

      // 3. Check duplicate subject code (excluding current subject)
      const duplicate = await client.query(
        `SELECT subject_id FROM SUBJECT
         WHERE subject_code = $1
         AND school_id = $2
         AND subject_id <> $3`,
        [base_code, school.school_id, subject_id]
      );

      if (duplicate.rows.length > 0) {
        throw new Apierror(400, "Subject already exists");
      }
    }

    // 4. Update subject details
    const updatedSubject = await client.query(
      `UPDATE SUBJECT
       SET subject_name = $1,
           subject_code = $2
       WHERE subject_id = $3
       AND school_id = $4
       RETURNING *`,
      [subjectName, base_code, subject_id,school.school_id]
    );

    // 5. Update existing CLASS_SUBJECT mappings
    // if subject code changes, update their class_subject_code too
    await client.query(
      `UPDATE CLASS_SUBJECT cs
       SET class_subject_code = $1 || '-0' || c.class_name
       FROM CLASS c
       WHERE cs.class_id = c.class_id
       AND cs.subject_id = $2
       AND cs.school_id = $3`,
      [base_code, subject_id, school.school_id]
    );

    // 6. Update class associations only if classes is provided
    if (classes !== undefined) {

      if (!Array.isArray(classes)) {
        throw new Apierror(400, "Classes must be an array");
      }

      // Remove duplicate class IDs
      const uniqueClasses = [...new Set(classes)];

      // Validate that all classes belong to this school
      const validClasses = await client.query(
        `SELECT class_id, class_name
         FROM CLASS
         WHERE class_id = ANY($1::int[])
         AND school_id = $2`,
        [uniqueClasses, school.school_id]
      );

      if (validClasses.rows.length !== uniqueClasses.length) {
        throw new Apierror(400, "One or more classes are invalid");
      }

      // Remove associations that are no longer required
      await client.query(
        `DELETE FROM CLASS_SUBJECT
         WHERE subject_id = $1
         AND school_id = $2
         AND NOT (class_id = ANY($3::int[]))`,
        [subject_id,school.school_id, uniqueClasses]
      );

      // Add newly selected class associations
      for (const cls of validClasses.rows) {

        const existingMapping = await client.query(
          `SELECT class_subject_id
           FROM CLASS_SUBJECT
           WHERE class_id = $1
           AND subject_id = $2
           AND school_id = $3`,
          [cls.class_id, subject_id, school.school_id]
        );

        if (existingMapping.rows.length === 0) {

          const class_sub_code =
            `${base_code}-0${cls.class_name}`;

          await client.query(
            `INSERT INTO CLASS_SUBJECT
             (subject_id, class_id, school_id, class_subject_code)
             VALUES ($1, $2, $3, $4)`,
            [
              subject_id,
              cls.class_id,
              school.school_id,
              class_sub_code
            ]
          );
        }
      }
    }

    // 7. Get updated class associations
    const updatedClasses = await client.query(
      `SELECT cs.*, c.class_name
       FROM CLASS_SUBJECT cs
       JOIN CLASS c ON c.class_id = cs.class_id
       WHERE cs.subject_id = $1
       AND cs.school_id = $2`,
      [subject_id, school.school_id]
    );

    await client.query("COMMIT");

    return res.status(200).json(
      new Apiresponse(200, "Subject updated successfully", {
        subject: updatedSubject.rows[0],
        classes: updatedClasses.rows
      })
    );

  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

// export const deletesubject = asynchandler(async(req,res)=>{
   
// })

export const assignclassteacher = asynchandler(async(req,res)=>{
   const school = req.user;

  if (!school) {
    throw new Apierror(401, "School not Authorized");
  }

  const {cl , section ,teacher,academic} = req.body
  if(!cl || !section || !teacher ||!academic){
    throw new Apierror(400,"Please fill all the required fields")
  }
   
  const cs_id = await pool.query(`SELECT * FROM CLASS_SECTION_ID WHERE class_id = $1 AND section_id = $2`,[cl,section])
  const assign = await pool.query(`INSERT INTO TEACHER_CLASS_SECTION(teacher_id,academic_year_id,class_section_id,school_id) VALUES ($1,$2,$3,$4) RETURNING *`,[teacher,academic,cs_id,school.school_id])
  
  if(assign.rows[0] <1){
    throw new Apierror(400,"Teacher not Assigned")
  }

  res.status(200)
  .json(new Apiresponse(200,"Teacher Assigned Successfully",assign.rows[0]))

})

export const assignclasssubjectteacher = asynchandler(async(req,res)=>{
   const school = req.user;

  if (!school) {
    throw new Apierror(401, "School not Authorized");
  }

  const {cl , section ,teacher,academic ,subject} = req.body
  if(!cl || !section || !teacher ||!academic ||!subject){
    throw new Apierror(400,"Please fill all the required fields")
  }
   
  const cs_id = await pool.query(`SELECT * FROM CLASS_SECTION_ID WHERE class_id = $1 AND section_id = $2`,[cl,section])
  const assign = await pool.query(`INSERT INTO TEACHER_SUBJECT_CLASS(teacher_id,academic_year_id,class_section_id,school_id,subject_id) VALUES ($1,$2,$3,$4,$5) RETURNING *`,[teacher,academic,cs_id,school.school_id,subject])
  
  if(assign.rows[0] <1){
    throw new Apierror(400,"Teacher not Assigned")
  }

  res.status(200)
  .json(new Apiresponse(200,"Teacher Assigned Successfully",assign.rows[0]))

})


//Admission

export const studentadmit = asynchandler(async(req,res)=>{
  const school = req.user;
  const step = req.params;
  if (!school) {
    throw new Apierror(401, "School not Authorized");
  }
  let student;

 switch (Number(step)) {
  case 1: {
    const { name, dob, gender, blood } = req.body;

    const password = crypto.randomBytes(16).toString("hex");

    // Password hash before storing
    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await pool.query(
      `INSERT INTO USERS
      (user_name, dob, gender, blood_group, school_id, status, user_password)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *`,
      [name, dob, gender, blood, school.school_id, active, hashedPassword]
    );

    let createdUser = user.rows[0];

    if (req.files?.profile_img?.[0]) {
      const upload = await uploadToCloudinary(
        req.files.profile_img[0].buffer,
        "admission/student_image",
        `${name}-${school.name}`
      );

      const updated = await pool.query(
        `UPDATE USERS
         SET profile_img = $1
         WHERE user_id = $2
         RETURNING *`,
        [upload.secure_url, createdUser.user_id]
      );

      createdUser = updated.rows[0];
    }

    return res.status(201).json({
      success: true,
      message: "User created successfully",
      data: createdUser
    });
  }

  case 2: {
    const {cl , section , previous_school , admission_date ,admission_number ,ay} = req.body;
   const st = await pool.query('INSERT INTO STUDENT(previous_school_name , admission_date , admission_no) VALUES ($1,$2,$3) RETURNING *',[previous_school,admission_date,admission_number])
    let createdst = st.rows[0];
    student = createdst.student_id
    const cs_id = await pool.query(`SELECT * FROM CLASS_SECTION_ID WHERE class_id = $1 AND section_id = $2`,[cl,section])
    const insert = await pool.query('INSERT INTO STUDENT_CLASS_SECTION(school_id ,academic_year_id , student_id,class_section_id) VALUES ($1,$2,$3,$4) RETURNING * ',[school.school_id,ay,createdst.student_id,cs_id.class_section_id])

     return res.status(201).json(new Apiresponse(200,"Student Created Successfully",createdst));
     break;
  }
 case 3: {
    const {
        father_name,
        father_email,
        father_number,
        father_occupation,
        mother_name,
        mother_email,
        mother_number,
        mother_occupation,
        address,
        city,
        state,
        country,
        pincode
    } = req.body;

    const { studentId } = req.params;

    if (!studentId) {
        throw new Apierror(400, "Student ID is required");
    }

    const updated = await pool.query(
        `UPDATE STUDENT st
         SET father_name = $1,
             father_email = $2,
             father_phone = $3,
             father_occupation = $4,
             mother_name = $5,
             mother_email = $6,
             mother_mobile = $7,
             mother_occupation = $8,
             address = $9,
             st_city = $10,
             st_state = $11,
             st_country = $12,
             pin_code = $13
         WHERE st.student_id = $14
         RETURNING st.*`,
        [
            father_name,
            father_email,
            father_number,
            father_occupation,
            mother_name,
            mother_email,
            mother_number,
            mother_occupation,
            address,
            city,
            state,
            country,
            pincode,
            studentId,
        ]
    );

    if (updated.rowCount === 0) {
        throw new Apierror(
            404,
            "Student not found or does not belong to this school"
        );
    }

    return res.status(200).json(
        new Apiresponse(
            200,
            "Parent and address information updated successfully",
            updated.rows[0]
        )
    );
}
 case 4: {
    const { studentId } = req.params;

    if (!studentId) {
        throw new Apierror(400, "Student ID is required");
    }

    const st = await pool.query(
        `SELECT
            st.student_id,
            st.admission_no,
            st.transfer_certificate,
            st.birth_certificate,
            st.aadhar_id,
            st.other_doc
         FROM STUDENT st
         JOIN USERS u
           ON u.user_id = st.user_id
         WHERE st.student_id = $1
           AND u.school_id = $2`,
        [studentId, school.school_id]
    );

    if (st.rowCount === 0) {
        throw new Apierror(
            404,
            "Student not found or does not belong to this school"
        );
    }

    const student = st.rows[0];

    
    const tc = req.files?.tc?.[0];
    const birth = req.files?.birth?.[0];
    const aadhar = req.files?.aadhar?.[0];
    const other = req.files?.other?.[0];


    const [upload1, upload2, upload3, upload4] = await Promise.all([
        tc
            ? uploadToCloudinary(
                tc.buffer,
                "admission/student_tc",
                `${student.admission_no}-tc`
            )
            : null,

        birth
            ? uploadToCloudinary(
                birth.buffer,
                "admission/student_birth",
                `${student.admission_no}-birth`
            )
            : null,

        aadhar
            ? uploadToCloudinary(
                aadhar.buffer,
                "admission/student_aadhar",
                `${student.admission_no}-aadhar`
            )
            : null,

        other
            ? uploadToCloudinary(
                other.buffer,
                "admission/student_other",
                `${student.admission_no}-other`
            )
            : null
    ]);

    const updated = await pool.query(
        `UPDATE STUDENT
         SET transfer_certificate = $1,
             birth_certificate = $2,
             aadhar_id = $3,
             other_doc = $4
         WHERE student_id = $5
         RETURNING *`,
        [
            upload1?.secure_url ?? student.transfer_certificate,
            upload2?.secure_url ?? student.birth_certificate,
            upload3?.secure_url ?? student.aadhar_id,
            upload4?.secure_url ?? student.other_doc,
            studentId
        ]
    );

    return res.status(200).json(
        new Apiresponse(
            200,
            "Student documents uploaded successfully",
            updated.rows[0]
        )
    );
}

  default: {
    return res.status(400).json({
      success: false,
      message: "Invalid step"
    });
  }
}
})




