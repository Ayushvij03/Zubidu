import express from "express";
import { getLLMResponse, startConversation} from "../controllers/llmController.js";
const router = express.Router();

router.post("/prompt", getLLMResponse);
router.post("/initiateGameConversation", startConversation);
export default router;
