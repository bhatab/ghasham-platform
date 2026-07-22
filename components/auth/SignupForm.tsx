"use client";
import { useState } from "react";
import {
  initiateRegistration,
  verifyOtpForRegistration,
  completeRegistration,
} from "@/actions/auth";

export default function SignupForm() {
  const [step, setStep] = useState(1);
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");

  const handleInitiate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await initiateRegistration(phone);
    if (res.success) {
      setStep(2);
    } else {
      alert(res.error);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await verifyOtpForRegistration(phone, otp);
    if (res.success) setStep(3);
    else alert(res.error);
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await completeRegistration({
      phone,
      password,
    });
    if (res.success) alert("تم التسجيل بنجاح!");
    else alert(res.error);
  };

  return (
    <div>
      {step === 1 && (
        <form onSubmit={handleInitiate}>
          <input
            type="text"
            placeholder="رقم الهاتف"
            onChange={(e) => setPhone(e.target.value)}
            required
          />
          <button type="submit">إرسال الرمز</button>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={handleVerify}>
          <input
            type="text"
            placeholder="رمز التحقق (OTP)"
            onChange={(e) => setOtp(e.target.value)}
            required
          />
          <button type="submit">تحقق</button>
        </form>
      )}

      {step === 3 && (
        <form onSubmit={handleComplete}>
          <input
            type="password"
            placeholder="كلمة المرور"
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button type="submit">إتمام التسجيل</button>
        </form>
      )}
    </div>
  );
}
