import path from "node:path";
import { fileURLToPath } from "node:url";
import { deleteApp, initializeApp } from "firebase/app";
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  generateEphemeralPassword,
  loadFirebaseConfigFromEnv,
  parseInviteCliArgs,
} from "./invite-teacher-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, "..");

function printUsage() {
  console.log(`
Uso:
  node scripts/invite-teacher.mjs --email <email> [--url <origin>] [--resend] [--emulator] [--dry-run]

Opções:
  --email <email>   E-mail do professor a convidar (obrigatório)
  --url <origin>    URL base do AulaPlay (padrão: AULAPLAY_INVITE_URL, NEXT_PUBLIC_APP_URL ou https://aulaplay-web.web.app)
  --resend          Reenvia o link de conclusão se a conta já estiver pendente
  --emulator        Conecta nos emuladores locais do Firebase (Auth 9099 / Firestore 8080)
  --dry-run         Valida argumentos e configuração sem criar usuário nem enviar e-mail
  --help, -h        Exibe esta ajuda

Variáveis de ambiente opcionais para modo admin:
  AULAPLAY_ADMIN_EMAIL / AULAPLAY_ADMIN_PASSWORD (preenchem createdBy e invitedAt no Firestore)
`);
}

async function main() {
  const loaded = loadFirebaseConfigFromEnv(appDir, process.env);
  let args;
  try {
    args = parseInviteCliArgs(process.argv.slice(2), loaded.env);
  } catch (err) {
    console.error(`[invite-teacher] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  if (args.help) {
    printUsage();
    return;
  }

  if (!loaded.isConfigured) {
    console.error(
      "[invite-teacher] Configuração do Firebase ausente. Defina NEXT_PUBLIC_FIREBASE_* em apps/lousa-viva/.env.local ou no ambiente.",
    );
    process.exit(1);
  }

  if (args.dryRun) {
    console.log(
      JSON.stringify(
        {
          ok: true,
          dryRun: true,
          email: args.email,
          continueUrl: args.continueUrl,
          projectId: loaded.firebaseConfig.projectId,
          emulator: args.emulator,
        },
        null,
        2,
      ),
    );
    return;
  }

  const primaryApp = initializeApp(loaded.firebaseConfig, "cli-primary");
  const secondaryApp = initializeApp(loaded.firebaseConfig, "cli-secondary");
  const primaryAuth = getAuth(primaryApp);
  const secondaryAuth = getAuth(secondaryApp);
  const db = getFirestore(primaryApp);

  if (args.emulator) {
    connectAuthEmulator(primaryAuth, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
    connectAuthEmulator(secondaryAuth, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }

  const adminEmail = (loaded.env.AULAPLAY_ADMIN_EMAIL || "").trim();
  const adminPassword = loaded.env.AULAPLAY_ADMIN_PASSWORD || "";
  const hasAdminCreds = Boolean(adminEmail && adminPassword);

  const actionCodeSettings = {
    url: args.continueUrl,
    handleCodeInApp: true,
  };

  try {
    let adminUid = "";
    if (hasAdminCreds) {
      const adminCred = await signInWithEmailAndPassword(
        primaryAuth,
        adminEmail,
        adminPassword,
      );
      adminUid = adminCred.user.uid;

      const existingSnap = await getDocs(
        query(
          collection(db, "teachers"),
          where("email", "==", args.email),
          limit(1),
        ),
      );
      const existingDoc = existingSnap.docs[0];
      if (existingDoc) {
        const data = existingDoc.data();
        if (data.onboardingCompleted !== false) {
          console.error(
            `[invite-teacher] O e-mail ${args.email} já concluiu o cadastro no AulaPlay. Nenhum dado foi alterado.`,
          );
          process.exitCode = 1;
          return;
        }
        if (!args.resend) {
          console.error(
            `[invite-teacher] O e-mail ${args.email} já possui convite pendente. Execute novamente com --resend para reenviar o link.`,
          );
          process.exitCode = 1;
          return;
        }
        await sendSignInLinkToEmail(primaryAuth, args.email, actionCodeSettings);
        await updateDoc(doc(db, "teachers", existingDoc.id), {
          invitedAt: serverTimestamp(),
        });
        console.log(
          `[invite-teacher] Link de conclusão reenviado para ${args.email} -> ${args.continueUrl}`,
        );
        return;
      }
    }

    const provisioningAuth = hasAdminCreds ? secondaryAuth : primaryAuth;
    const tempSecret = generateEphemeralPassword();
    let newUid = "";
    let alreadyInAuth = false;

    try {
      const cred = await createUserWithEmailAndPassword(
        provisioningAuth,
        args.email,
        tempSecret,
      );
      newUid = cred.user.uid;
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String(err.code || "")
          : "";
      if (code === "auth/email-already-in-use") {
        alreadyInAuth = true;
      } else {
        throw err;
      }
    }

    if (alreadyInAuth) {
      if (!args.resend) {
        console.error(
          `[invite-teacher] O e-mail ${args.email} já existe no Firebase Auth. Se o cadastro estiver pendente, reenvie pelo /admin ou passe --resend.`,
        );
        process.exitCode = 1;
        return;
      }
      await sendSignInLinkToEmail(primaryAuth, args.email, actionCodeSettings);
      console.log(
        `[invite-teacher] Link de conclusão reenviado para ${args.email} -> ${args.continueUrl}`,
      );
      return;
    }

    const teacherPayload = {
      uid: newUid,
      email: args.email.slice(0, 320),
      displayName: "",
      photoURL: null,
      provider: "password",
      active: true,
      onboardingCompleted: false,
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
      ...(hasAdminCreds
        ? {
            createdBy: adminUid,
            invitedAt: serverTimestamp(),
          }
        : {}),
    };

    await setDoc(doc(db, "teachers", newUid), teacherPayload);
    await sendSignInLinkToEmail(primaryAuth, args.email, actionCodeSettings);

    console.log(
      `[invite-teacher] Convite criado e enviado para ${args.email} (uid=${newUid}) -> ${args.continueUrl}`,
    );
  } finally {
    await signOut(secondaryAuth).catch(() => {});
    await signOut(primaryAuth).catch(() => {});
    await deleteApp(secondaryApp).catch(() => {});
    await deleteApp(primaryApp).catch(() => {});
  }
}

void main().catch((err) => {
  const code =
    err && typeof err === "object" && "code" in err ? ` (${err.code})` : "";
  console.error(
    `[invite-teacher] Falha${code}: ${err instanceof Error ? err.message : String(err)}`,
  );
  process.exit(1);
});
