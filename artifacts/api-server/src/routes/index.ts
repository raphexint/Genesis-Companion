import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import paystackRouter from "./paystack";
import adminRouter from "./admin";
import smsRouter from "./sms";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(paystackRouter);
router.use(adminRouter);
router.use(smsRouter);

export default router;
