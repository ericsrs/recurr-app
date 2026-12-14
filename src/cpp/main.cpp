#include <iostream>  /* cout   */
#include <thread>    /* PostThreadMessage  */
#include <string>    /* string */
#include <windows.h> /* */
#include <mutex>     /* mutex */

#include "headers/json.hpp"   /* nhlomann */
#include "headers/recorder.h" /* Recorder */
#include "headers/player.h"   /* Player   */

#define WM_START_RECORDING (WM_USER + 1)
#define WM_STOP_RECORDING  (WM_USER + 2)
#define WM_EXIT            (WM_USER + 3)

// build command
// g++ -std=c++17 -D_WIN32_WINNT=0x0601 -O2 -Iheaders main.cpp source/player.cpp source/recorder.cpp -o macro_engine.exe -static -static-libgcc -static-libstdc++

using json = nlohmann::json;


std::mutex  outMutex;
std::thread playThread;
void respond(const json& msg)
{
    std::lock_guard<std::mutex> lock(outMutex);   // only one thread prints at a time
    std::cout << msg.dump() << "\n";
    std::cout.flush();
}


void stdinLoop(DWORD mainThreadId)
{
    std::string line;
    while (std::getline(std::cin, line))
    {
        if (line.empty()) 
            continue;

        try
        {
            json cmd = json::parse(line);
            std::string action = cmd["cmd"];

            if (action == "startRecording")
            {
                // tell main thread to register the hook
                PostThreadMessage(mainThreadId, WM_START_RECORDING, 0, 0);
            }
            else if (action == "stopRecording")
            {
                // tell main thread to unregister the hook
                PostThreadMessage(mainThreadId, WM_STOP_RECORDING, 0, 0);
            }
            else if (action == "playback")
            {
                // check if player is already playing a macro
                if (!Player::instance().tryBegin())
                {
                    respond({ {"error", "already playing"} });
                    continue;
                }

                if (playThread.joinable()) 
                    playThread.join();   // the previous play thread has finished

                DWORD delayMs = cmd.value("delayMs", 3000);
                int   runs    = cmd.value("runs", 1);

                Player::instance().load(cmd["file"]);

                // run the new thread
                playThread = std::thread([delayMs, runs] {
                    Player::instance().play(delayMs, runs);
                    respond({ {"status", "playback"} });
                });
            }
            else if (action == "stopPlayback")
            {
                Player::instance().cancel();
            }
            else if (action == "exit")
            {
                Player::instance().cancel();
                if (playThread.joinable()) 
                    playThread.join();

                PostThreadMessage(mainThreadId, WM_EXIT, 0, 0);
                break;
            }
        }
        catch (const std::exception& e)
        {
            respond({ {"error", e.what()} });
        }
    }

    PostQuitMessage(0);
}


int main()
{
    std::cerr << "macro_engine starting...\n";

    SetProcessDPIAware();

    DWORD mainThreadId = GetCurrentThreadId(); // grab before spawning thread

    std::thread inputThread(stdinLoop, mainThreadId);

    MSG msg;
    while (GetMessage(&msg, nullptr, 0, 0))
    {
        if (msg.message == WM_START_RECORDING)
        {
            Recorder::instance().start(); // hook registered on main thread ✓
            respond({ {"status", "recording"} });
        }
        else if (msg.message == WM_STOP_RECORDING)
        {
            Recorder::instance().stop();
            json events = Recorder::instance().getEventsAsJson();
            respond({ {"status", "stopped"}, {"events", events} });
        }
        else if (msg.message == WM_EXIT)
        {
            PostQuitMessage(0);
        }
        else
        {
            TranslateMessage(&msg);
            DispatchMessage(&msg);
        }
    }

    inputThread.join();
    return 0;
}
