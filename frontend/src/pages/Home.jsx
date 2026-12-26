import { signInWithPopup } from "firebase/auth"
import { auth, googleProvider } from "../../utils/firebase.js"
import api from "../../utils/axios.js";
import { FcGoogle } from "react-icons/fc";
import { useDispatch, useSelector } from "react-redux";
import { setUserdata } from "../redux/userSlice.js";
import Slider from "../components/SideBar.jsx";
import ChatArea from "../components/ChatArea.jsx";
import Artifact from "../components/Artifact.jsx";
import { useToast } from "../components/useToast.js";

function Home() {
    const { userData } = useSelector(state => state.user)
    const dispatch = useDispatch();
    const toast = useToast();

    const handleLogin = async (token) => {
        try {
            const { data } = await api.post("/api/auth/login", token)
            dispatch(setUserdata(data))
        } catch (error) {
            toast(error?.response?.data?.message || "Failed to sign in on server", "error")
        }
    }

    const googleLogin = async () => {
        try {
            const data = await signInWithPopup(auth, googleProvider)
            const token = await data.user.getIdToken()
            await handleLogin({ token })
        } catch (error) {
            if (error?.code === "auth/popup-closed-by-user" || error?.code === "auth/cancelled-popup-request") {
                return
            }
            toast(error?.message || "Google sign-in failed", "error")
        }
    }

    return (
        <div className="h-screen flex bg-[#0d0f14] text-white overflow-hidden">
            <Slider />
            <ChatArea />
            <Artifact />
            {!userData && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur">
                    <div className="w-85 bg-[#13151c] border border-white/8 rounded-2xl p-7 flex flex-col gap-5">
                        <div className="flex flex-col gap-1">
                            <h2 className="text-[17px] font-semibold text-slate-100 tracking-tight">
                                Welcome to oneAI
                            </h2>
                            <p className="text-[13px] text-slate-500">
                                Sign in to continue using the app.
                            </p>
                        </div>
                        <button
                            className="w-full flex items-center justify-center gap-3 py-2.75 rounded-xl text-sm font-medium text-black/90 bg-white hover:bg-gray-200 transition-all duration-150 cursor-pointer"
                            onClick={googleLogin}
                        >
                            <FcGoogle size={15} />
                            Continue with Google
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}

export default Home
