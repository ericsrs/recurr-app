// player.h

#pragma once

#include <windows.h>
#include <vector>
#include <string>
#include <iostream>
#include <fstream>
#include <atomic>

#include "../headers/json.hpp"   /* nhlomann */
#include "../headers/keyEvent.h" /* keyEvent */

using json = nlohmann::json;


/*******************************************************
 * CLASS - Player
 * -----------------------------------------------------
 * This class
********************************************************/


class Player
{
public:
    static Player& instance();

    void load(const std::string& macroPath);
    void play(DWORD delayMs, int runs);
    void cancel();
    bool tryBegin();

private:
    Player() = default;
    ~Player() = default;
    Player(const Player&) = delete;
    Player& operator=(const Player&) = delete;

    void releaseModifiers();
    void sendKey(DWORD vkCode, bool keyDown);
    void sendMouse(const KeyEvent& e);   
    static bool isMouseEvent(DWORD vkCode);  
    bool sleepCancellable(DWORD ms);

    std::atomic<bool> playing{false}; // flag if a macro is currently playing
    std::atomic<bool> cancelRequested{false}; // flag to cancel a macro

    std::vector<KeyEvent> events;
};