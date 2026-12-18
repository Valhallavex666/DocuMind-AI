export default function RootLayout({ children }) {
    return (
      <html lang="en">
        <body style={{ margin: 0, backgroundColor: "#f0f2f5", fontFamily: "system-ui, sans-serif" }}>
          {children}
        </body>
      </html>
    );
  }
