import { Router } from "express";
import { addfeatures, addplan, addSchool, addticket, createroles, deletefeature, deleteplan, deleteschool, deleteticket, getallusers, getfeatures, getplans, getschools, getsingleschool, gettickets, updateFeaturePlans, updateplan, updateschool, updateticket } from "../controllers/superadmin.controller.js";
import { upload } from "../middleware/multer.middleware.js";

const superadminrouter = Router()


//post api
superadminrouter.route("/addschool").post(addSchool)
superadminrouter.route("/addfeatures").post(addfeatures)
superadminrouter.route("/addplan").post(addplan)
superadminrouter.route("/createticket").post(addticket)
superadminrouter.route("/addrole").post(createroles)



//get apis
superadminrouter.route("/getschools").get(getschools)
superadminrouter.route("/gettickets").get(gettickets)
superadminrouter.route("/getfeatures").get(getfeatures)
superadminrouter.route("/getplans").get(getplans)
superadminrouter.route("/getsingleschool/:id").get(getsingleschool)
superadminrouter.route("/getallusers").get(getallusers)


//patch api
superadminrouter.route("/updateschool").patch(upload.single("logo"),updateschool)
superadminrouter.route("/updateplan").patch(updateplan)
superadminrouter.route("/updateticket").patch(updateticket)
superadminrouter.route("/features/:featureId/plans").patch(updateFeaturePlans)
//delete api
superadminrouter.route("/deleteschool/:id").delete(deleteschool)
superadminrouter.route("/deleteplan/:id").delete(deleteplan)
superadminrouter.route("/deletefeature/:id").delete(deletefeature)
superadminrouter.route("/deleteticket/:id").delete(deleteticket)

export {superadminrouter}