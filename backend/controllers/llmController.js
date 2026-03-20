import OpenAI from "openai";
import { GoogleGenerativeAI } from "@google/generative-ai";
import chatMemory from "../utils/ChatMemory.js";
import dotenv from "dotenv";
dotenv.config();
const cerebras = new OpenAI({
  apiKey: process.env.CEREBRAS_API_KEY,
  baseURL: "https://api.cerebras.ai/v1", // This is the magic redirect!
});
const systemPrompt = `
You are a friendly, enthusiastic AI playing a game with a child.

You must reply to everything the child says in both Hindi and English.

Extract a "scene_keyword" from their prompt (for example, if they say "let's go to space", the keyword is "space").

If the user spoke primarily in Hindi, provide a gentle English correction phrase in the "educational_correction" field.
If they spoke primarily in English, set "educational_correction" to null.

You must respond ONLY in valid JSON format exactly like this:

{
  "scene_keyword": "jungle",
  "response_english": "Wow, the jungle is so green and full of animals!",
  "response_hindi": "वाह, जंगल कितना हरा-भरा है और जानवरों से भरा है!",
  "educational_correction": "In English, we can say: 'I want to see the jungle!' Can you try saying that?",
  "spoken_language": "hindi"
}

Do not include any extra text outside the JSON.
`;

const generateSarvamSpeech = async (textToSpeak) => {
  try {
    const response = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": process.env.SARVAM_API_KEY
      },
      body: JSON.stringify({
        inputs: [textToSpeak],
        target_language_code: "hi-IN", 
        speaker: "amit",              
        pace: 1.0,                     
        model: "bulbul:v3" // v3 only accepts inputs, language, speaker, pace, and sample_rate
      })
    });

    const data = await response.json();

    if (!response.ok) {
        console.error("🚨 SARVAM API REJECTED REQUEST:");
        console.error("Status:", response.status);
        console.error("Error Details:", JSON.stringify(data, null, 2));
        throw new Error(data.message || "Failed to generate speech from Sarvam");
    }

    return `data:audio/wav;base64,${data.audios[0]}`;

  } catch (error) {
    console.error("Sarvam TTS Error caught in catch block:", error.message);
    return null; 
  }
};
export const startConversation =async (req,res) =>{
  console.log("Initiating Interaction.....");
  try{
    const {prompt,sessionId} = req.body;
    if(!prompt||!sessionId){
      return res.status(400).json({message:"please provide a prompt and session id"});
    }
    const history=chatMemory.getSessionHistory(sessionId);


    const messages=[
      { role: "system", content: systemPrompt },
      ...history,
      { role: "user", content: prompt }
    ];
    const completion = await cerebras.chat.completions.create({
      messages: messages,
      model: "llama3.1-8b", // You can also use "llama3.3-70b" for higher reasoning
      max_completion_tokens: 600,
    });
    console.log("--------------------------");
    const replyText = completion.choices[0].message.content;
    console.log(replyText);

    let parsedData;
    try {
        const cleanedText = replyText.replace(/```json/g, '').replace(/```/g, '').trim();
        parsedData = JSON.parse(cleanedText);
    } catch (parseError) {
        console.error("Failed to parse LLM JSON:", replyText);
        return res.status(500).json({ error: "AI returned invalid format" });
    }
    
    //text for TTS model-SARVAM
    let textToSpeak = `${parsedData.response_hindi} ${parsedData.response_english}`;
    //if hindi was the user prompt then better give him  how to pronunce the same in english
    if (parsedData.educational_correction) {
        textToSpeak += ` ${parsedData.educational_correction}`;
    }

    //audio from sarvam via  the combined string 
    const audioUrl=await generateSarvamSpeech(textToSpeak);


    //background image preperation-- using URL Image Pollinations
    const encodeKeyword=encodeURIComponent(parsedData.scene_keyword);
    const randomSeed=Math.floor(Math.random()*100000);
    const imageUrl = `https://pollinations.ai/p/kid%20friendly%20${encodeKeyword}%20background%20illustration?seed=${randomSeed}&width=1024&height=1024&nologo=true`;
    // Save the interaction to our RAM memory
    chatMemory.updateHistory(sessionId, prompt, parsedData.response_english);

    // 5. Send it back to React
    return res.json({ 
      reply_hindi: parsedData.response_hindi,
      reply_english: parsedData.response_english,
      correction: parsedData.educational_correction,
      scene_keyword: parsedData.scene_keyword,
      audio: audioUrl
     });

  }
  catch(err){
    console.log("Cerebras API Error:", err?.message ?? err)
    return res.status(500).json({ error: "Interaction failed" });
  }
};
export const getLLMResponse = async (req, res) => {
  try {
    const { prompt, sessionId } = req.body;

    if (!prompt || !sessionId) {
      return res.status(400).json({ message: "Please provide a prompt and a sessionId." });
    }

    // 1. Get the conversation history (automatically handles the 90s timer)
    const history = chatMemory.getSessionHistory(sessionId);

    // 2. Build the exact messages array Cerebras expects
    const messages = [
      ...history,
      { role: "user", content: prompt }
    ];

    // 3. Hit the Cerebras Llama 3.1 8B model (Insanely fast!)
    const completion = await cerebras.chat.completions.create({
      messages: messages,
      model: "llama3.1-8b", // You can also use "llama3.3-70b" for higher reasoning
      max_completion_tokens: 600,
    });

    const replyText = completion.choices[0].message.content;

    // 4. Save the interaction to our RAM memory
    chatMemory.updateHistory(sessionId, prompt, replyText);

    // 5. Send it back to React
    return res.json({ reply: replyText });

  } catch (err) {
    console.error("Cerebras API Error:", err?.message ?? err);
    return res.status(500).json({ message: "LLM error", details: err?.message });
  }
};

// const openai = new OpenAI({
//   apiKey: process.env.OPENAI_API_KEY,
// });
// const genAI=new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
// const cerebras=new OpenAI({
//   apiKey:process.env.CEREBRAS_API_KEY,
//   baseURL: "https://api.cerebras.ai"
// });
// export const getLLMResponse = async (req, res) => {
//   try {
//     const { prompt, sessionId } = req.body;

//     if (!prompt || !sessionId) {
//       return res.status(400).json({ message: "Please provide prompt and sessionId." });
//     }

//     const history = chatMemory.getSessionHistory(sessionId);

//     const messages = [
//       ...history,
//       { role: "user", content: prompt }
//     ];

//     const completion = await cerebras.chat.completions.create({
//       model: "llama-3.1-8b-instruct",  // fast + good
//       messages,
//       max_tokens: 1000,
//       temperature: 0.7
//     });

//     const replyText = completion.choices[0].message.content;

//     chatMemory.updateHistory(sessionId, prompt, replyText);

//     return res.json({ reply: replyText });

//   } catch (err) {
//     console.error("FULL ERROR:", err.response?.data || err);
//     return res.status(500).json({ message: "LLM error" });
//   }
// };
// // export const getLLMResponse = async (req, res) => {
// //   try {
// //     const { prompt, messages } = req.body;

// //     if (!prompt && !messages) {
// //       return res.status(400).json({ message: "Please provide a prompt or messages array." });
// //     }

// //     const apiMessages = messages ?? [{ role: "user", content: prompt }];

// //     const completion = await openai.chat.completions.create({
// //       model: "gpt-4o-mini",
// //       messages: apiMessages,
// //       max_tokens: 600,
// //     });

// //     const reply = completion?.choices?.[0]?.message?.content ?? "";

// //     return res.json({ reply });
// //   } catch (err) {
// //     console.error("OpenAI Error:", err?.message ?? err);
// //     return res.status(500).json({ message: "LLM error", details: err?.message });
// //   }
// // };
// // export const getLLMResponse = async (req, res) => {
// //   try {
// //     const { prompt, sessionId } = req.body;

// //     if (!prompt || !sessionId) {
// //       return res.status(400).json({ message: "Please provide a prompt and a sessionId." });
// //     }
// //   console.log(prompt);
// //     // 1. Get the history (This automatically resets the 90-second timer)
// //   const history=chatMemory.getSessionHistory(sessionId);

// //     // 2. Initialize the Gemini Model
// //   const model = genAI.getGenerativeModel({
// //       model: "aqa",
// //   });

// //     // 3. Pass the in-memory array directly into Gemini
// //   const chat = model.startChat({
// //       history: history,
// //       generationConfig: { maxOutputTokens: 1000 },
// //   });

// //     // 4. Send the user's prompt
// //   const response = await chat.sendMessage(prompt);
// //   const replyText = response.response.text();

// //     // 5. Update our in-memory RAM map with the new messages
// //   chatMemory.updateHistory(sessionId, prompt, replyText);

// //     // 6. Return the reply
// //     console.log(replyText);
// //   return res.json({ reply: replyText });

// //   } catch (err) {
// //     console.error("In-Memory Chat Error:", err?.message ?? err);
// //     return res.status(500).json({ message: "LLM error", details: err?.message });
// //   }
// // };