"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import {
	Form,
	FormControl,
	FormDescription,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "~/components/ui/form";
import { Input } from "~/components/ui/input";
import { Separator } from "~/components/ui/separator";
import { api } from "~/trpc/react";

const securitySchema = z
	.object({
		currentPassword: z.string().min(1, "Current password is required"),
		newPassword: z.string().min(6, "Password must be at least 6 characters"),
		confirmPassword: z.string(),
	})
	.refine((data) => data.newPassword === data.confirmPassword, {
		message: "Passwords do not match",
		path: ["confirmPassword"],
	});

type SecurityFormValues = z.infer<typeof securitySchema>;

export default function SettingsSecurityPage() {
	const [forgotMode, setForgotMode] = useState(false);
	const [resetCode, setResetCode] = useState("");
	const [resetPassword, setResetPassword] = useState("");

	const changePasswordMutation = api.settings.changePassword.useMutation({
		onSuccess: () => {
			toast.success("Password changed successfully");
			form.reset();
		},
		onError: (err) => {
			toast.error(`Failed to change password: ${err.message}`);
		},
	});

	const requestResetMutation = api.settings.requestPasswordReset.useMutation({
		onSuccess: (res) => {
			toast.success(`Verification code sent to ${res.email}`);
			setForgotMode(true);
		},
		onError: (err) => {
			toast.error(err.message || "Failed to send reset code");
		},
	});

	const confirmResetMutation = api.settings.confirmPasswordReset.useMutation({
		onSuccess: () => {
			toast.success("Password reset successfully");
			setForgotMode(false);
			setResetCode("");
			setResetPassword("");
		},
		onError: (err) => {
			toast.error(err.message || "Invalid or expired reset code");
		},
	});

	const form = useForm<SecurityFormValues>({
		resolver: zodResolver(securitySchema),
		defaultValues: {
			currentPassword: "",
			newPassword: "",
			confirmPassword: "",
		},
	});

	const onSubmit = (data: SecurityFormValues) => {
		changePasswordMutation.mutate({
			currentPassword: data.currentPassword,
			newPassword: data.newPassword,
		});
	};

	return (
		<div className="space-y-6">
			<div>
				<h3 className="text-lg font-medium">Security</h3>
				<p className="text-muted-foreground text-sm">
					Manage your password and security preferences.
				</p>
			</div>
			<Separator />

			<Card>
				<CardHeader>
					<CardTitle>Change Password</CardTitle>
					<CardDescription>
						Ensure your account is using a long, random password to stay secure.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Form {...form}>
						<form
							className="space-y-4 sm:max-w-md"
							onSubmit={form.handleSubmit(onSubmit)}
						>
							<FormField
								control={form.control}
								name="currentPassword"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Current Password</FormLabel>
										<FormControl>
											<Input type="password" {...field} />
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>

							<FormField
								control={form.control}
								name="newPassword"
								render={({ field }) => (
									<FormItem>
										<FormLabel>New Password</FormLabel>
										<FormControl>
											<Input type="password" {...field} />
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>

							<FormField
								control={form.control}
								name="confirmPassword"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Confirm New Password</FormLabel>
										<FormControl>
											<Input type="password" {...field} />
										</FormControl>
										<FormMessage />
									</FormItem>
								)}
							/>

							<div className="flex flex-wrap items-center gap-3 pt-2">
								<Button
									disabled={
										changePasswordMutation.isPending || !form.formState.isDirty
									}
									type="submit"
								>
									{changePasswordMutation.isPending
										? "Updating..."
										: "Update Password"}
								</Button>
								<Button
									disabled={requestResetMutation.isPending}
									onClick={() => requestResetMutation.mutate()}
									type="button"
									variant="link"
								>
									{requestResetMutation.isPending
										? "Sending reset code..."
										: "Forgot password?"}
								</Button>
							</div>
						</form>
					</Form>

					{forgotMode && (
						<div className="border-border/70 bg-muted/20 mt-6 space-y-3 rounded-xl border p-4 sm:max-w-md">
							<h4 className="text-sm font-semibold">
								Reset via Email Verification Code
							</h4>
							<p className="text-muted-foreground text-xs">
								Enter the 6-digit code sent to your account email and choose a
								new password.
							</p>
							<div className="space-y-2">
								<Input
									maxLength={6}
									onChange={(e) => setResetCode(e.target.value)}
									placeholder="6-digit code"
									value={resetCode}
								/>
								<Input
									onChange={(e) => setResetPassword(e.target.value)}
									placeholder="New password (min 6 characters)"
									type="password"
									value={resetPassword}
								/>
							</div>
							<div className="flex gap-2">
								<Button
									disabled={
										confirmResetMutation.isPending ||
										resetCode.trim().length !== 6 ||
										resetPassword.length < 6
									}
									onClick={() =>
										confirmResetMutation.mutate({
											code: resetCode.trim(),
											newPassword: resetPassword,
										})
									}
									size="sm"
									type="button"
								>
									{confirmResetMutation.isPending
										? "Resetting..."
										: "Confirm Password Reset"}
								</Button>
								<Button
									onClick={() => setForgotMode(false)}
									size="sm"
									type="button"
									variant="ghost"
								>
									Cancel
								</Button>
							</div>
						</div>
					)}
				</CardContent>
			</Card>
		</div>
	);
}
