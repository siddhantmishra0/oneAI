import { AnimatePresence, motion } from "motion/react"
import { Crown, X } from "lucide-react"
import { useDispatch, useSelector } from "react-redux"
import { createOrder } from '../features/createOrder'
import { verifyPayment } from '../features/verifyPayment'
import getCurrentUser from '../features/getCurrentUser'
import { setUserdata } from '../redux/userSlice'
import { useToast } from './useToast'

function BillingDrawer({ open, onClose }) {
    const { userData } = useSelector(state => state.user)
    const dispatch = useDispatch()
    const toast = useToast()

    const handleUpgrade = async (plan) => {
        try {
            const data = await createOrder(plan)
            const key = data?.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID
            if (!data?.order?.id || !key) {
                throw new Error("Payment checkout is not configured")
            }
            if (!window.Razorpay) {
                throw new Error("Razorpay SDK failed to load. Please refresh and try again.")
            }

            const options = {
                key,
                amount: data.order.amount,
                currency: data.order.currency,
                name: "oneAI",
                description: `${data?.plan?.name || plan} Plan`,
                order_id: data.order.id,
                handler: async (response) => {
                    try {
                        await verifyPayment(response)
                        const updatedUser = await getCurrentUser()
                        if (updatedUser) dispatch(setUserdata(updatedUser))
                        toast("Plan upgraded successfully!", "success")
                        onClose?.()
                    } catch (error) {
                        toast(error?.message || "Payment verification failed", "error")
                    }
                }
            }

            const razorpay = new window.Razorpay(options)
            razorpay.open()
        } catch (error) {
            toast(error?.message || "Could not start checkout", "error")
        }
    }

    const credits = userData?.credits ?? 0
    const totalCredits = userData?.totalCredits || 100
    const progressPct = Math.min(100, Math.max(0, (credits / totalCredits) * 100))

    return (
        <AnimatePresence>
            {open && (
                <>
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 0.5 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="fixed inset-0 bg-black z-40"
                    />
                    <motion.div
                        initial={{ x: "100%" }}
                        animate={{ x: 0 }}
                        exit={{ x: "100%" }}
                        transition={{ duration: 0.25 }}
                        className="fixed right-0 top-0 z-50 h-screen w-[380px] max-w-[92vw] bg-[#0f1117] border-l border-white/10 shadow-2xl flex flex-col"
                    >
                        <div className='flex items-center justify-between p-5 border-b border-white/10'>
                            <div>
                                <div className='text-white text-lg font-semibold'>Billing</div>
                                <div className='text-slate-400 text-sm'>Plans & Credits</div>
                            </div>
                            <button
                                onClick={onClose}
                                className='w-9 h-9 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center border-none cursor-pointer'
                            >
                                <X size={15} className='text-slate-300' />
                            </button>
                        </div>

                        <div className='p-5'>
                            <div className='rounded-xl border border-white/10 bg-white/4 p-4'>
                                <div className='flex justify-between items-center'>
                                    <div>
                                        <p className='text-slate-400 text-sm'>Current plan</p>
                                        <h3 className='text-white text-xl font-bold capitalize'>
                                            {userData?.plan || "free"}
                                        </h3>
                                    </div>
                                    <Crown className='text-yellow-400' />
                                </div>

                                <div className='mt-5'>
                                    <div className='flex justify-between text-xs text-slate-400 mb-2'>
                                        <span>Credits</span>
                                        <span>{credits}/{totalCredits}</span>
                                    </div>
                                    <div className='h-2 rounded-full bg-white/10 overflow-hidden'>
                                        <div
                                            className='h-full bg-indigo-500 transition-all duration-500'
                                            style={{ width: `${progressPct}%` }}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className='px-5 flex-1 overflow-auto space-y-4 pb-6'>
                            <div className='rounded-xl border border-white/10 p-4'>
                                <h3 className='text-white font-semibold'>Starter Plan</h3>
                                <p className='text-indigo-400 text-2xl font-bold mt-2'>₹199</p>
                                <p className='text-slate-400 text-sm mt-1'>500 Credits</p>
                                <button
                                    onClick={() => handleUpgrade("starter")}
                                    className='mt-4 w-full rounded-lg bg-indigo-600 hover:bg-indigo-700 py-2 text-white border-none cursor-pointer'
                                >
                                    Upgrade
                                </button>
                            </div>
                            <div className='rounded-xl border border-white/10 p-4'>
                                <h3 className='text-white font-semibold'>Pro Plan</h3>
                                <p className='text-indigo-400 text-2xl font-bold mt-2'>₹499</p>
                                <p className='text-slate-400 text-sm mt-1'>1000 Credits</p>
                                <button
                                    onClick={() => handleUpgrade("pro")}
                                    className='mt-4 w-full rounded-lg bg-indigo-600 hover:bg-indigo-700 py-2 text-white border-none cursor-pointer'
                                >
                                    Upgrade
                                </button>
                            </div>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    )
}

export default BillingDrawer
