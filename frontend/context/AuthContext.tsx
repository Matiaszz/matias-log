"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  ReactNode,
} from "react";
import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from "firebase/auth";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { auth, storage } from "@/lib/firebase";
import { userService } from "@/lib/services/user.service";
import {
  UserResponseDto,
  GoogleLoginDto,
  UpdateProfileDto,
  DEFAULT_PROFILE_PICTURE,
  isCreatorRole,
} from "@/types/user.types";

export interface PendingGoogleUser {
  idToken: string;
  firebaseUid: string;
  email: string | null;
  suggestedFirstName: string;
  suggestedLastName: string;
  photoUrl?: string;
}

export interface RegisterFormData {
  firstName: string;
  lastName: string;
  occupation: string;
  company: string;
  photoFile?: File | null;
  photoPreview?: string | null;
}

interface AuthContextType {
  firebaseUser: FirebaseUser | null;
  user: UserResponseDto | null;
  isCreator: boolean;
  idToken: string | null;
  loading: boolean;
  authActionLoading: boolean;
  isPendingRegistration: boolean;
  pendingGoogleUser: PendingGoogleUser | null;
  error: string | null;
  getFreshIdToken: () => Promise<string | null>;
  signInWithGoogle: () => Promise<void>;
  completeRegistration: (data: RegisterFormData) => Promise<boolean>;
  cancelRegistration: () => Promise<void>;
  updateProfile: (data: UpdateProfileDto) => Promise<boolean>;
  uploadProfilePicture: (file: File) => Promise<boolean>;
  refreshUser: () => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function getFileExtension(filename: string): "png" | "jpg" | "jpeg" | null {
  const ext = filename.split(".").pop()?.toLowerCase();
  if (ext === "png") return "png";
  if (ext === "jpg") return "jpg";
  if (ext === "jpeg") return "jpeg";
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserResponseDto | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authActionLoading, setAuthActionLoading] = useState<boolean>(false);
  const [isPendingRegistration, setIsPendingRegistration] = useState<boolean>(false);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<PendingGoogleUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const getFreshIdToken = useCallback(async (): Promise<string | null> => {
    const activeFirebaseUser = auth.currentUser || firebaseUser;
    if (!activeFirebaseUser) return idToken;
    try {
      const fresh = await activeFirebaseUser.getIdToken();
      setIdToken(fresh);
      return fresh;
    } catch {
      return idToken;
    }
  }, [firebaseUser, idToken]);

  const syncBackendUser = useCallback(async (fUser: FirebaseUser) => {
    try {
      const token = await fUser.getIdToken();
      setIdToken(token);

      const meResponse = await userService.getMe(token);

      if (meResponse.success && meResponse.data) {
        setUser(meResponse.data);
        setIsPendingRegistration(false);
        setPendingGoogleUser(null);
        return;
      }

      const nameParts = (fUser.displayName || "").trim().split(/\s+/);
      const suggestedFirstName = nameParts[0] || "";
      const suggestedLastName = nameParts.slice(1).join(" ") || "";

      setPendingGoogleUser({
        idToken: token,
        firebaseUid: fUser.uid,
        email: fUser.email,
        suggestedFirstName,
        suggestedLastName,
        photoUrl: fUser.photoURL || undefined,
      });
      setIsPendingRegistration(true);
      setUser(null);
    } catch {
      setError("Não foi possível carregar os dados da sua conta.");
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fUser) => {
      setFirebaseUser(fUser);

      if (fUser) {
        await syncBackendUser(fUser);
      } else {
        setUser(null);
        setIdToken(null);
        setIsPendingRegistration(false);
        setPendingGoogleUser(null);
      }

      setLoading(false);
    });

    return () => unsubscribe();
  }, [syncBackendUser]);

  const signInWithGoogle = async () => {
    try {
      setError(null);
      setAuthActionLoading(true);
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const result = await signInWithPopup(auth, provider);
      const fUser = result.user;
      const token = await fUser.getIdToken();
      setIdToken(token);

      const nameParts = (fUser.displayName || "").trim().split(/\s+/);
      const suggestedFirstName = nameParts[0] || "";
      const suggestedLastName = nameParts.slice(1).join(" ") || "";

      const loginPayload: GoogleLoginDto = {
        idToken: token,
        firstName: suggestedFirstName,
        lastName: suggestedLastName,
        photoUrl: fUser.photoURL || DEFAULT_PROFILE_PICTURE,
      };

      const response = await userService.googleLogin(loginPayload);

      if (response.success && response.data) {
        setUser(response.data);
        setIsPendingRegistration(false);
        setPendingGoogleUser(null);
      } else {
        setPendingGoogleUser({
          idToken: token,
          firebaseUid: fUser.uid,
          email: fUser.email,
          suggestedFirstName,
          suggestedLastName,
          photoUrl: fUser.photoURL || undefined,
        });
        setIsPendingRegistration(true);
      }
    } catch (err: unknown) {
      const fbErr = err as { code?: string };
      if (
        fbErr.code !== "auth/popup-closed-by-user" &&
        fbErr.code !== "auth/cancelled-popup-request"
      ) {
        setError("Não foi possível entrar com o Google. Tente novamente.");
      }
    } finally {
      setAuthActionLoading(false);
    }
  };

  const completeRegistration = async (data: RegisterFormData): Promise<boolean> => {
    const freshToken = (await getFreshIdToken()) || pendingGoogleUser?.idToken;
    if (!pendingGoogleUser || !freshToken) {
      setError("Sua sessão expirou. Tente entrar novamente.");
      return false;
    }

    try {
      setAuthActionLoading(true);
      setError(null);

      let chosenPhotoUrl = pendingGoogleUser.photoUrl || DEFAULT_PROFILE_PICTURE;

      if (data.photoFile) {
        const ext = getFileExtension(data.photoFile.name);
        if (ext) {
          const mimeType = ext === "png" ? "image/png" : "image/jpeg";
          const storageRef = ref(
            storage,
            `pictures/${pendingGoogleUser.firebaseUid}/profilePicture.${ext}`
          );
          await uploadBytes(storageRef, data.photoFile, { contentType: mimeType });
          const rawUrl = await getDownloadURL(storageRef);
          chosenPhotoUrl = `${rawUrl}${rawUrl.includes("?") ? "&" : "?"}v=${Date.now()}`;
        }
      }

      const payload: GoogleLoginDto = {
        idToken: freshToken,
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        occupation: data.occupation.trim(),
        company: data.company.trim(),
        photoUrl: chosenPhotoUrl,
      };

      const response = await userService.googleLogin(payload);

      if (!response.success || !response.data) {
        setError(response.error?.message || "Não foi possível concluir seu cadastro.");
        return false;
      }

      setUser(response.data);
      setIsPendingRegistration(false);
      setPendingGoogleUser(null);
      return true;
    } catch {
      setError("Ocorreu um erro ao salvar seu cadastro. Tente novamente.");
      return false;
    } finally {
      setAuthActionLoading(false);
    }
  };

  const cancelRegistration = async () => {
    setIsPendingRegistration(false);
    setPendingGoogleUser(null);
    await firebaseSignOut(auth);
    setUser(null);
    setIdToken(null);
  };

  const updateProfile = async (data: UpdateProfileDto): Promise<boolean> => {
    const token = await getFreshIdToken();
    if (!token) {
      setError("Faça login para atualizar seu perfil.");
      return false;
    }

    try {
      setAuthActionLoading(true);
      setError(null);
      const res = await userService.updateProfile(data, token);

      if (res.success && res.data) {
        setUser(res.data);
        return true;
      }

      setError(res.error?.message || "Não foi possível salvar as alterações.");
      return false;
    } catch {
      setError("Erro de conexão ao salvar alterações.");
      return false;
    } finally {
      setAuthActionLoading(false);
    }
  };

  const uploadProfilePicture = async (file: File): Promise<boolean> => {
    const token = await getFreshIdToken();
    if (!firebaseUser || !token) {
      setError("Faça login para alterar sua foto.");
      return false;
    }

    const ext = getFileExtension(file.name);
    if (!ext) {
      setError("Use apenas imagens PNG ou JPG.");
      return false;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("A imagem deve ter no máximo 5 MB.");
      return false;
    }

    try {
      setAuthActionLoading(true);
      setError(null);

      const mimeType = ext === "png" ? "image/png" : "image/jpeg";
      const storageRef = ref(storage, `pictures/${firebaseUser.uid}/profilePicture.${ext}`);

      await uploadBytes(storageRef, file, { contentType: mimeType });
      const rawUrl = await getDownloadURL(storageRef);
      const downloadUrl = `${rawUrl}${rawUrl.includes("?") ? "&" : "?"}v=${Date.now()}`;

      const res = await userService.updateProfile({ photoUrl: downloadUrl }, token);

      if (res.success && res.data) {
        setUser(res.data);
        return true;
      }

      setError(res.error?.message || "Não foi possível atualizar sua foto.");
      return false;
    } catch {
      setError("Não foi possível enviar a imagem. Tente novamente.");
      return false;
    } finally {
      setAuthActionLoading(false);
    }
  };

  const refreshUser = async () => {
    const token = await getFreshIdToken();
    if (!token) return;
    try {
      const res = await userService.getMe(token);
      if (res.success && res.data) {
        setUser(res.data);
      }
    } catch {
      // Ignore silent refresh failure
    }
  };

  const signOut = async () => {
    try {
      setAuthActionLoading(true);
      await firebaseSignOut(auth);
      setUser(null);
      setIdToken(null);
      setIsPendingRegistration(false);
      setPendingGoogleUser(null);
      setError(null);
    } finally {
      setAuthActionLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        user,
        isCreator: isCreatorRole(user),
        idToken,
        loading,
        authActionLoading,
        isPendingRegistration,
        pendingGoogleUser,
        error,
        getFreshIdToken,
        signInWithGoogle,
        completeRegistration,
        cancelRegistration,
        updateProfile,
        uploadProfilePicture,
        refreshUser,
        signOut,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth deve ser usado dentro de um AuthProvider");
  }
  return context;
}
